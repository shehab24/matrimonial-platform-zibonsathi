'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ProfileStatus, ReportStatus } from '@prisma/client';
import { assignBiodataId } from '@/lib/biodata-id';
import { notify } from '@/lib/notifications';
import { adminProfileInputSchema } from '@/lib/profile-schema';
import { normalizePhone } from '@/lib/phone';
import { deletePhotoFiles } from '@/lib/photo-storage';

const APPROVAL_BONUS_CREDITS = 1;
// Also identifies the grant in the ledger, so keep it stable once users have received it
const APPROVAL_BONUS_NOTE = 'বায়োডাটা অনুমোদনের বোনাস - ১টি ফ্রি সংযোগ';

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== 'ADMIN') {
    throw new Error('ADMIN_REQUIRED');
  }
  return session;
}

export async function getAdminStats() {
  try {
    await requireAdmin();

    const [totalUsers, pendingProfiles, openReports] = await Promise.all([
      prisma.user.count(),
      prisma.profile.count({ where: { status: ProfileStatus.PENDING_APPROVAL } }),
      prisma.report.count({ where: { status: ReportStatus.OPEN } }),
    ]);

    return { success: true, stats: { totalUsers, pendingProfiles, openReports } };
  } catch (error) {
    console.error('getAdminStats error:', error);
    return { success: false, error: 'পরিসংখ্যান লোড ব্যর্থ হয়েছে' };
  }
}

export async function listPendingProfiles() {
  try {
    await requireAdmin();

    const profiles = await prisma.profile.findMany({
      where: { status: ProfileStatus.PENDING_APPROVAL },
      include: {
        user: { select: { id: true, email: true, name: true, createdAt: true } },
        photos: { where: { isPrimary: true }, take: 1 },
      },
      orderBy: { updatedAt: 'asc' },
    });

    return { success: true, profiles };
  } catch (error) {
    console.error('listPendingProfiles error:', error);
    return { success: false, error: 'প্রোফাইল লোড ব্যর্থ হয়েছে' };
  }
}

export async function approveProfile(profileId: string) {
  try {
    const session = await requireAdmin();

    // Normally assigned on submission already; this covers older biodatas submitted before that
    const biodataId = await assignBiodataId(profileId);

    const profile = await prisma.$transaction(async (tx) => {
      const approved = await tx.profile.update({
        where: { id: profileId },
        data: {
          status: ProfileStatus.APPROVED,
          approvedAt: new Date(),
          approvedBy: session.user.id,
          oderId: biodataId,
        },
      });

      // One free connection on the first approval only - re-approving after an edit doesn't grant another
      const alreadyGranted = await tx.creditLedger.findFirst({
        where: { userId: approved.userId, type: 'ADJUSTMENT', note: APPROVAL_BONUS_NOTE },
        select: { id: true },
      });
      if (!alreadyGranted) {
        const balance = await tx.creditBalance.upsert({
          where: { userId: approved.userId },
          create: { userId: approved.userId, balance: APPROVAL_BONUS_CREDITS },
          update: { balance: { increment: APPROVAL_BONUS_CREDITS } },
        });
        await tx.creditLedger.create({
          data: {
            userId: approved.userId,
            type: 'ADJUSTMENT',
            amount: APPROVAL_BONUS_CREDITS,
            balanceBefore: balance.balance - APPROVAL_BONUS_CREDITS,
            balanceAfter: balance.balance,
            note: APPROVAL_BONUS_NOTE,
          },
        });
      }

      return approved;
    });

    await notify(profile.userId, 'PROFILE_APPROVED');

    // Trigger photocard auto-post (fire-and-forget)
    if (biodataId) triggerPhotocardWebhook(biodataId);

    return { success: true, biodataId };
  } catch (error) {
    console.error('approveProfile error:', error);
    return { success: false, error: 'অনুমোদন ব্যর্থ হয়েছে' };
  }
}

/** Fire-and-forget webhook to photocard bot for auto-posting */
function triggerPhotocardWebhook(biodataId: string) {
  const webhookUrl = process.env.PHOTOCARD_WEBHOOK_URL;
  const webhookSecret = process.env.PHOTOCARD_WEBHOOK_SECRET;
  if (!webhookUrl || !webhookSecret) {
    console.log('Photocard webhook not configured, skipping auto-post');
    return;
  }
  fetch(webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${webhookSecret}`,
    },
    body: JSON.stringify({ biodataId }),
  }).catch((error) => {
    console.error('Photocard webhook error (non-blocking):', error.message);
  });
}

export async function rejectProfile(profileId: string, reason: string) {
  try {
    await requireAdmin();

    const profile = await prisma.profile.update({
      where: { id: profileId },
      data: {
        status: ProfileStatus.REJECTED,
        adminNote: reason,
      },
    });

    await notify(profile.userId, 'PROFILE_REJECTED');

    return { success: true };
  } catch (error) {
    console.error('rejectProfile error:', error);
    return { success: false, error: 'প্রত্যাখ্যান ব্যর্থ হয়েছে' };
  }
}

export async function suspendProfile(profileId: string, reason: string) {
  try {
    await requireAdmin();

    // Hides the biodata from browse; approving it again restores it
    await prisma.profile.update({
      where: { id: profileId },
      data: { status: ProfileStatus.SUSPENDED, adminNote: reason || null },
    });

    return { success: true };
  } catch (error) {
    console.error('suspendProfile error:', error);
    return { success: false, error: 'স্থগিত করা ব্যর্থ হয়েছে' };
  }
}

/**
 * Edit a member's biodata (admin only), e.g. to fix a typo or remove inappropriate text.
 * Unlike a member's own edit, this keeps the current status, so an approved biodata stays published.
 * Gender is locked once a biodata number is assigned, because the ZBM/ZBF prefix depends on it.
 */
export async function adminUpdateProfile(profileId: string, data: Record<string, unknown>) {
  try {
    await requireAdmin();

    const parsed = adminProfileInputSchema.safeParse(data);
    if (!parsed.success) {
      const badEmail = parsed.error.issues.some((i) => i.path[0] === 'contactEmail');
      return { success: false, error: badEmail ? 'সঠিক ইমেইল ঠিকানা দিন' : 'তথ্যগুলো সঠিক নয়, আবার দেখে নিন' };
    }

    const existing = await prisma.profile.findUnique({ where: { id: profileId }, select: { oderId: true, gender: true } });
    if (!existing) return { success: false, error: 'বায়োডাটা পাওয়া যায়নি' };

    const fields = { ...parsed.data };

    // Numbers are optional for an admin (imported biodatas may lack one), but must be valid if given
    for (const key of ['phoneNumber', 'guardianPhone'] as const) {
      if (!fields[key]) { fields[key] = null; continue; }
      const phone = normalizePhone(fields[key]);
      if (!phone) return { success: false, error: 'মোবাইল নম্বর সঠিক নয়' };
      fields[key] = phone;
    }

    if (existing.oderId) delete fields.gender;

    const dob = fields.dateOfBirth ? new Date(fields.dateOfBirth) : null;
    const profile = await prisma.profile.update({
      where: { id: profileId },
      data: { ...fields, dateOfBirth: dob && !Number.isNaN(dob.getTime()) ? dob : null },
    });

    revalidatePath('/', 'layout');
    return { success: true, oderId: profile.oderId };
  } catch (error) {
    console.error('adminUpdateProfile error:', error);
    return { success: false, error: 'বায়োডাটা আপডেট ব্যর্থ হয়েছে' };
  }
}

/**
 * Permanently delete a biodata (admin only). The member's account stays, so they can log in and write a new one.
 * Photos and view history cascade; connections involving this biodata (and their messages) are removed too,
 * since they cannot exist without it.
 */
export async function deleteProfile(profileId: string) {
  try {
    await requireAdmin();

    const photos = await prisma.profilePhoto.findMany({ where: { profileId }, select: { id: true } });
    await prisma.$transaction(async (tx) => {
      const connectionFilter = { OR: [{ senderProfileId: profileId }, { receiverProfileId: profileId }] };
      await tx.message.deleteMany({ where: { connection: connectionFilter } });
      await tx.connection.deleteMany({ where: connectionFilter });
      await tx.profile.delete({ where: { id: profileId } });
    });
    await deletePhotoFiles(photos.map(p => p.id));

    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error) {
    console.error('deleteProfile error:', error);
    return { success: false, error: 'বায়োডাটা মুছে ফেলা ব্যর্থ হয়েছে' };
  }
}

export async function suspendUser(userId: string) {
  try {
    await requireAdmin();

    await prisma.user.update({
      where: { id: userId },
      data: { isSuspended: true },
    });

    return { success: true };
  } catch (error) {
    console.error('suspendUser error:', error);
    return { success: false, error: 'স্থগিত করা ব্যর্থ হয়েছে' };
  }
}

export async function restoreUser(userId: string) {
  try {
    await requireAdmin();

    await prisma.user.update({
      where: { id: userId },
      data: { isSuspended: false },
    });

    return { success: true };
  } catch (error) {
    console.error('restoreUser error:', error);
    return { success: false, error: 'পুনরুদ্ধার ব্যর্থ হয়েছে' };
  }
}

export async function listReports() {
  try {
    await requireAdmin();

    const reports = await prisma.report.findMany({
      where: { status: ReportStatus.OPEN },
      include: {
        submitter: { select: { id: true, email: true, name: true } },
        // The reported biodata's numbers, so an admin can call them to check a FAKE_CONTACT report
        target: {
          select: {
            id: true, email: true, name: true,
            profile: { select: { id: true, oderId: true, phoneNumber: true, guardianPhone: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return { success: true, reports };
  } catch (error) {
    console.error('listReports error:', error);
    return { success: false, error: 'রিপোর্ট লোড ব্যর্থ হয়েছে' };
  }
}

export async function resolveReport(reportId: string, note: string) {
  try {
    await requireAdmin();

    await prisma.report.update({
      where: { id: reportId },
      data: {
        status: ReportStatus.RESOLVED,
        adminNote: note,
        resolvedAt: new Date(),
      },
    });

    return { success: true };
  } catch (error) {
    console.error('resolveReport error:', error);
    return { success: false, error: 'রিপোর্ট সমাধান ব্যর্থ হয়েছে' };
  }
}

/**
 * Confirm a FAKE_CONTACT report: return the credit the reporter spent on that connection, resolve the report
 * and tell them. Safe against double clicks: the credit goes back at most once per connection.
 */
export async function refundFakeContactReport(reportId: string, note: string) {
  try {
    await requireAdmin();

    const result = await prisma.$transaction(async (tx) => {
      const report = await tx.report.findUnique({ where: { id: reportId } });
      if (!report || report.reason !== 'FAKE_CONTACT' || !report.connectionId) return 'NOT_REFUNDABLE' as const;
      if (report.refundedAt) return 'ALREADY' as const;
      const connection = await tx.connection.findUnique({
        where: { id: report.connectionId },
        select: { id: true, senderId: true, creditSpent: true, receiverProfileId: true },
      });
      if (!connection || connection.senderId !== report.submitterId || connection.creditSpent <= 0) return 'NOT_REFUNDABLE' as const;
      const earlier = await tx.creditLedger.findFirst({
        where: { connectionId: connection.id, type: 'REFUND' },
        select: { id: true },
      });
      if (earlier) return 'ALREADY' as const;

      // Claim the report first: a second concurrent click finds it already refunded and stops
      const claimed = await tx.report.updateMany({
        where: { id: report.id, refundedAt: null },
        data: { refundedAt: new Date(), status: ReportStatus.RESOLVED, resolvedAt: new Date(), adminNote: note || null },
      });
      if (claimed.count === 0) return 'ALREADY' as const;

      const balance = await tx.creditBalance.upsert({
        where: { userId: connection.senderId },
        create: { userId: connection.senderId, balance: connection.creditSpent },
        update: { balance: { increment: connection.creditSpent } },
      });
      await tx.creditLedger.create({
        data: {
          userId: connection.senderId,
          type: 'REFUND',
          amount: connection.creditSpent,
          balanceBefore: balance.balance - connection.creditSpent,
          balanceAfter: balance.balance,
          connectionId: connection.id,
          note: 'ভুয়া নম্বরের রিপোর্ট যাচাই করে ক্রেডিট ফেরত',
        },
      });
      return { userId: connection.senderId, profileId: connection.receiverProfileId };
    });

    if (result === 'NOT_REFUNDABLE') return { success: false, error: 'এই রিপোর্টে ক্রেডিট ফেরত দেওয়া যায় না' };
    if (result === 'ALREADY') return { success: false, error: 'এই সংযোগের ক্রেডিট আগেই ফেরত দেওয়া হয়েছে' };

    await notify(result.userId, 'CREDIT_REFUNDED', result.profileId);
    return { success: true };
  } catch (error) {
    console.error('refundFakeContactReport error:', error);
    return { success: false, error: 'ক্রেডিট ফেরত ব্যর্থ হয়েছে' };
  }
}

/** Set which verification badges a biodata shows (after an admin has checked them, e.g. by phone) */
/** Mark a biodata as verified by the admin team (after a phone call), or take the mark away */
export async function setProfileVerified(profileId: string, verified: boolean) {
  try {
    await requireAdmin();
    await prisma.profile.update({
      where: { id: profileId },
      data: { verifiedAt: verified ? new Date() : null, verifiedBadges: [] },
    });
    revalidatePath('/admin/biodatas');
    return { success: true };
  } catch (error) {
    console.error('setProfileVerified error:', error);
    return { success: false, error: 'যাচাইকরণ সংরক্ষণ ব্যর্থ হয়েছে' };
  }
}

/**
 * Approve or reject a member's photo. Only approved photos are shown to anyone but the owner and admins;
 * a rejected one stays in the member's photo manager (marked) until they delete it.
 */
export async function reviewPhoto(photoId: string, decision: 'APPROVE' | 'REJECT') {
  try {
    await requireAdmin();
    const photo = await prisma.profilePhoto.findUnique({
      where: { id: photoId },
      select: { id: true, status: true, profile: { select: { id: true, userId: true } } },
    });
    if (!photo) return { success: false, error: 'ছবি পাওয়া যায়নি' };
    const status = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    if (photo.status !== status) {
      await prisma.profilePhoto.update({ where: { id: photo.id }, data: { status, reviewedAt: new Date() } });
      await notify(photo.profile.userId, decision === 'APPROVE' ? 'PHOTO_APPROVED' : 'PHOTO_REJECTED', photo.profile.id);
    }
    revalidatePath('/admin/photos');
    revalidatePath('/admin/biodatas');
    return { success: true };
  } catch (error) {
    console.error('reviewPhoto error:', error);
    return { success: false, error: 'ছবি রিভিউ ব্যর্থ হয়েছে' };
  }
}

/** Remove an unsuitable photo from a biodata */
export async function adminDeletePhoto(photoId: string) {
  try {
    await requireAdmin();
    const photo = await prisma.profilePhoto.findUnique({ where: { id: photoId } });
    if (!photo) return { success: false, error: 'ছবি পাওয়া যায়নি' };
    await prisma.$transaction(async (tx) => {
      await tx.profilePhoto.delete({ where: { id: photo.id } });
      if (photo.isPrimary) {
        const next = await tx.profilePhoto.findFirst({ where: { profileId: photo.profileId }, orderBy: { createdAt: 'asc' } });
        if (next) await tx.profilePhoto.update({ where: { id: next.id }, data: { isPrimary: true } });
      }
    });
    await deletePhotoFiles([photo.id]);
    revalidatePath('/admin/biodatas');
    return { success: true };
  } catch (error) {
    console.error('adminDeletePhoto error:', error);
    return { success: false, error: 'ছবি মুছে ফেলা ব্যর্থ হয়েছে' };
  }
}

export async function createCreditPackage(data: {
  name: string;
  description?: string;
  credits: number;
  price: number;
  currency?: string;
}) {
  try {
    await requireAdmin();

    const pkg = await prisma.creditPackage.create({
      data: {
        name: data.name,
        description: data.description,
        credits: data.credits,
        price: data.price,
        currency: data.currency ?? 'BDT',
      },
    });

    return { success: true, package: pkg };
  } catch (error) {
    console.error('createCreditPackage error:', error);
    return { success: false, error: 'প্যাকেজ তৈরি ব্যর্থ হয়েছে' };
  }
}

export async function listCreditPackages() {
  try {
    await requireAdmin();

    const packages = await prisma.creditPackage.findMany({
      orderBy: { credits: 'asc' },
    });

    return { success: true, packages };
  } catch (error) {
    console.error('listCreditPackages error:', error);
    return { success: false, error: 'প্যাকেজ লোড ব্যর্থ হয়েছে' };
  }
}

export async function listAllUsers() {
  try {
    await requireAdmin();

    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isSuspended: true,
        emailVerified: true,
        createdAt: true,
        lastActiveAt: true,
        profile: {
          select: { status: true, displayName: true, oderId: true },
        },
        creditBalance: { select: { balance: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return { success: true, users };
  } catch (error) {
    console.error('listAllUsers error:', error);
    return { success: false, error: 'ব্যবহারকারী লোড ব্যর্থ হয়েছে' };
  }
}

const MAX_GIFT_CREDITS = 100;
const DEFAULT_GIFT_NOTE = 'অ্যাডমিনের পক্ষ থেকে উপহার';

/** Admin gift: adds free connection credits to any user's balance, recorded in their ledger. */
export async function grantCredits(userId: string, amount: number, note?: string) {
  try {
    await requireAdmin();

    if (!Number.isInteger(amount) || amount < 1 || amount > MAX_GIFT_CREDITS) {
      return { success: false, error: `১ থেকে ${MAX_GIFT_CREDITS.toLocaleString('bn-BD')} এর মধ্যে সংখ্যা দিন` };
    }
    const cleanNote = note?.trim().slice(0, 200) || DEFAULT_GIFT_NOTE;

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) return { success: false, error: 'ব্যবহারকারী পাওয়া যায়নি' };

    const balance = await prisma.$transaction(async (tx) => {
      const updated = await tx.creditBalance.upsert({
        where: { userId },
        create: { userId, balance: amount },
        update: { balance: { increment: amount } },
      });
      await tx.creditLedger.create({
        data: {
          userId,
          type: 'ADJUSTMENT',
          amount,
          balanceBefore: updated.balance - amount,
          balanceAfter: updated.balance,
          note: cleanNote,
        },
      });
      return updated.balance;
    });

    revalidatePath('/admin/users');
    revalidatePath('/credits');
    return { success: true, balance };
  } catch (error) {
    console.error('grantCredits error:', error);
    return { success: false, error: 'সংযোগ দেওয়া ব্যর্থ হয়েছে' };
  }
}

export async function toggleCreditPackage(packageId: string, isActive: boolean) {
  try {
    await requireAdmin();

    await prisma.creditPackage.update({
      where: { id: packageId },
      data: { isActive },
    });

    return { success: true };
  } catch (error) {
    console.error('toggleCreditPackage error:', error);
    return { success: false, error: 'প্যাকেজ আপডেট ব্যর্থ হয়েছে' };
  }
}

export async function deleteCreditPackage(packageId: string) {
  try {
    await requireAdmin();

    // Payments reference their package, so a package with payment history
    // can't be removed without losing that history — deactivate it instead.
    const paymentCount = await prisma.payment.count({ where: { packageId } });
    if (paymentCount > 0) {
      return {
        success: false,
        error: `এই প্যাকেজে ${paymentCount} টি পেমেন্ট রেকর্ড আছে, তাই মুছে ফেলা যাবে না। এর বদলে নিষ্ক্রিয় করুন।`,
      };
    }

    await prisma.creditPackage.delete({ where: { id: packageId } });

    return { success: true };
  } catch (error) {
    console.error('deleteCreditPackage error:', error);
    return { success: false, error: 'প্যাকেজ মুছে ফেলা ব্যর্থ হয়েছে' };
  }
}
