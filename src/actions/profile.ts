'use server';

import { assignBiodataId } from '@/lib/biodata-id';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { actionError } from '@/lib/action-error';
import { ProfileStatus } from '@prisma/client';
import { profileInputSchema } from '@/lib/profile-schema';
import { normalizePhone } from '@/lib/phone';
import { notifyNewBiodataSubmitted } from '@/lib/telegram-notify';

export async function getMyProfile() {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: await actionError('notAuthorized') };
  }

  const profile = await prisma.profile.findUnique({
    where: { userId: session.user.id },
    include: { photos: true },
  });

  if (!profile) {
    return { success: false, error: await actionError('profileNotFound') };
  }

  return { success: true, profile };
}

export async function upsertProfile(data: {
  displayName?: string;
  dateOfBirth?: string;
  gender?: 'MALE' | 'FEMALE';
  division?: string;
  district?: string;
  upazila?: string;
  country?: string;
  education?: string;
  educationDetails?: string;
  occupation?: string;
  occupationDetails?: string;
  monthlyIncome?: string;
  maritalStatus?: 'NEVER_MARRIED' | 'DIVORCED' | 'WIDOWED';
  numberOfChildren?: number;
  fatherAlive?: boolean;
  motherAlive?: boolean;
  siblings?: number;
  familyType?: string;
  familyStatus?: string;
  prayerHabit?: string;
  beardOrHijab?: string;
  mazhab?: string;
  sect?: string;
  heightInches?: number | null;
  weightKg?: number | null;
  skinTone?: string;
  aboutMe?: string;
  partnerPreferences?: string;
  partnerAgeMin?: number | null;
  partnerAgeMax?: number | null;
  partnerHeightMin?: number | null;
  partnerHeightMax?: number | null;
  partnerEducation?: string | null;
  partnerMaritalStatuses?: string[];
  partnerDivisions?: string[];
  partnerPrayer?: string | null;
  partnerMazhab?: string | null;
  phoneNumber?: string;
  guardianPhone?: string;
  contactEmail?: string;
  hadiaPledge?: number | null;
  removalPledgeAccepted?: boolean;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: await actionError('notAuthorized') };
  }

  const parsed = profileInputSchema.safeParse(data);
  if (!parsed.success) {
    const badEmail = parsed.error.issues.some((i) => i.path[0] === 'contactEmail');
    return { success: false, error: await actionError(badEmail ? 'emailInvalid' : 'profileSaveFailed') };
  }

  try {
    const existing = await prisma.profile.findUnique({
      where: { userId: session.user.id },
    });

    const { removalPledgeAccepted, ...fields } = parsed.data;

    // Mobile number is mandatory for every member, and stored normalized
    const phoneNumber = normalizePhone(fields.phoneNumber);
    if (!phoneNumber) {
      return { success: false, error: await actionError('phoneInvalid') };
    }
    fields.phoneNumber = phoneNumber;
    // Email is mandatory too: it is one of the contact details a connection reveals
    if (!fields.contactEmail) {
      return { success: false, error: await actionError('emailInvalid') };
    }
    // A range typed the wrong way round (max below min) is still clearly meant as that range
    for (const [lo, hi] of [['partnerAgeMin', 'partnerAgeMax'], ['partnerHeightMin', 'partnerHeightMax']] as const) {
      const a = fields[lo];
      const b = fields[hi];
      if (a != null && b != null && a > b) [fields[lo], fields[hi]] = [b, a];
    }
    // Gender is fixed once set: it decides the ZBM/ZBF biodata number
    if (existing?.gender) delete fields.gender;
    const dob = fields.dateOfBirth ? new Date(fields.dateOfBirth) : null;
    const updateData: Record<string, unknown> = {
      ...fields,
      dateOfBirth: dob && !Number.isNaN(dob.getTime()) ? dob : null,
    };

    // Keep the original acceptance time; unticking clears it
    if (removalPledgeAccepted !== undefined) {
      updateData.removalPledgeAcceptedAt = removalPledgeAccepted
        ? existing?.removalPledgeAcceptedAt ?? new Date()
        : null;
    }

    // If profile was APPROVED, reset to DRAFT on update
    if (existing?.status === ProfileStatus.APPROVED) {
      updateData.status = ProfileStatus.DRAFT;
      updateData.approvedAt = null;
    }

    const profile = await prisma.profile.upsert({
      where: { userId: session.user.id },
      update: updateData,
      create: {
        userId: session.user.id,
        ...updateData,
      },
    });

    return { success: true, profile };
  } catch (error) {
    console.error('upsertProfile error:', error);
    return { success: false, error: await actionError('profileSaveFailed') };
  }
}

export async function submitForApproval() {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: await actionError('notAuthorized') };
  }

  try {
    const profile = await prisma.profile.findUnique({
      where: { userId: session.user.id },
    });

    if (!profile) {
      return { success: false, error: await actionError('profileNotFound') };
    }

    if (profile.status === ProfileStatus.PENDING_APPROVAL) {
      return { success: false, error: await actionError('alreadyPending') };
    }

    // A biodata suspended by an admin stays hidden until an admin restores it
    if (profile.status === ProfileStatus.SUSPENDED) {
      return { success: false, error: await actionError('profileSuspended') };
    }

    // Height and complexion are shown on every listing card, so a biodata can't go to review without them
    if (!profile.heightInches || !profile.skinTone) {
      return { success: false, error: await actionError('physicalRequired') };
    }

    // Both commitments on the last form step are required before review
    if (profile.hadiaPledge === null || !profile.removalPledgeAcceptedAt) {
      return { success: false, error: await actionError('pledgeRequired') };
    }

    // The biodata no. (ZBM-00001 / ZBF-00001) is given on submission, so the biodata has its public link
    // while under review. Kept if it's later rejected or resubmitted.
    const biodataId = await assignBiodataId(profile.id);

    await prisma.profile.update({
      where: { userId: session.user.id },
      data: { status: ProfileStatus.PENDING_APPROVAL },
    });

    // Send Telegram notification to admin (fire-and-forget)
    if (biodataId && profile.gender) {
      const isResubmission = profile.status === ProfileStatus.REJECTED;
      notifyNewBiodataSubmitted(biodataId, profile.gender, isResubmission).catch(console.error);
    }

    return { success: true };
  } catch (error) {
    console.error('submitForApproval error:', error);
    return { success: false, error: await actionError('submitFailed') };
  }
}

export async function getPublicProfile(id: string) {
  const session = await auth();

  const profile = await prisma.profile.findUnique({
    where: { id },
    include: { photos: true, user: { select: { id: true, createdAt: true } } },
  });

  if (!profile || profile.status !== ProfileStatus.APPROVED || !profile.isVisible) {
    return { success: false, error: await actionError('profileNotFound') };
  }

  // Strip contact info by default
  const safeProfile = {
    ...profile,
    phoneNumber: null as string | null,
    guardianPhone: null as string | null,
    contactEmail: null as string | null,
  };

  // Check if requesting user has ACCEPTED connection
  if (session?.user?.id) {
    const connection = await prisma.connection.findFirst({
      where: {
        status: 'ACCEPTED',
        OR: [
          { senderId: session.user.id, receiverProfileId: id },
          { receiverId: session.user.id, senderProfileId: id },
        ],
      },
    });

    if (connection) {
      // Contact numbers are what a connection pays for, so both are always shown
      safeProfile.phoneNumber = profile.phoneNumber;
      safeProfile.guardianPhone = profile.guardianPhone;
      safeProfile.contactEmail = profile.contactEmail;
    }
  }

  return { success: true, profile: safeProfile };
}
