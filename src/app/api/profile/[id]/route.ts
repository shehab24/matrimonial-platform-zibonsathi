import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { actionError } from '@/lib/action-error';
import { ProfileStatus, ConnectionStatus } from '@prisma/client';
import { isImportedEmail } from '@/lib/imported-biodata';
import { getPhotoAccess, type PhotoAccess } from '@/lib/access';
import { expectationScore, hasExpectations, MATCH_SELECT, type MatchBreakdown, type PartnerExpectations } from '@/lib/match-score';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const session = await auth();

  // Accepts the internal ID or the public biodata no. (any case), so /biodata/zbf-00010 works too
  const profile = await prisma.profile.findFirst({
    where: { OR: [{ id }, { oderId: { equals: id, mode: 'insensitive' } }] },
    include: {
      // Only photos an admin has approved; the owner sees pending ones in their photo manager
      photos: { where: { status: 'APPROVED' }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], select: { url: true, isPrimary: true } },
      user: { select: { id: true, createdAt: true, email: true, lastActiveAt: true } },
    },
  });

  // The owner can preview their own biodata at any status (e.g. while it's under review); everyone else
  // only sees approved, visible biodatas
  const isOwner = !!session?.user?.id && profile?.userId === session.user.id;
  if (!profile || (!isOwner && (profile.status !== ProfileStatus.APPROVED || !profile.isVisible))) {
    return NextResponse.json({ error: await actionError('profileNotFound') }, { status: 404 });
  }

  // Record a view for the owner's dashboard stats (logged-in visitors only, never the owner)
  if (session?.user?.id && session.user.id !== profile.userId) {
    await prisma.recentlyViewed
      .upsert({
        where: { userId_profileId: { userId: session.user.id, profileId: profile.id } },
        create: { userId: session.user.id, profileId: profile.id },
        update: { viewedAt: new Date() },
      })
      .catch((error) => console.error('record view error:', error));
  }

  // Strip contact info by default
  const safeProfile = {
    id: profile.id,
    oderId: profile.oderId,
    // The name is part of the paid contact details: only sent once unlocked (or to the owner)
    displayName: session?.user?.id === profile.userId ? profile.displayName : null,
    dateOfBirth: profile.dateOfBirth,
    gender: profile.gender,
    religion: profile.religion,
    sect: profile.sect,
    heightInches: profile.heightInches,
    weightKg: profile.weightKg,
    skinTone: profile.skinTone,
    country: profile.country,
    division: profile.division,
    district: profile.district,
    upazila: profile.upazila,
    education: profile.education,
    educationDetails: profile.educationDetails,
    occupation: profile.occupation,
    occupationDetails: profile.occupationDetails,
    monthlyIncome: profile.monthlyIncome,
    maritalStatus: profile.maritalStatus,
    numberOfChildren: profile.numberOfChildren,
    fatherAlive: profile.fatherAlive,
    motherAlive: profile.motherAlive,
    siblings: profile.siblings,
    familyType: profile.familyType,
    familyStatus: profile.familyStatus,
    prayerHabit: profile.prayerHabit,
    beardOrHijab: profile.beardOrHijab,
    mazhab: profile.mazhab,
    aboutMe: profile.aboutMe,
    partnerPreferences: profile.partnerPreferences,
    // Structured expected partner, shown in the প্রত্যাশিত জীবনসঙ্গী section
    partnerAgeMin: profile.partnerAgeMin,
    partnerAgeMax: profile.partnerAgeMax,
    partnerHeightMin: profile.partnerHeightMin,
    partnerHeightMax: profile.partnerHeightMax,
    partnerEducation: profile.partnerEducation,
    partnerMaritalStatuses: profile.partnerMaritalStatuses,
    partnerDivisions: profile.partnerDivisions,
    partnerPrayer: profile.partnerPrayer,
    partnerMazhab: profile.partnerMazhab,
    // URLs only: /api/photo decides per request whether the viewer gets the photo or a blurred copy
    photos: profile.photos,
    // What the page should say about the photos (a lock, a request button); the image route enforces it
    photoAccess: null as PhotoAccess | null,
    photoVisibility: profile.photoVisibility,
    // Verified by the admin team over the phone (no documents are kept)
    verified: !!profile.verifiedAt,
    // When the member last used the site, shown to everyone. Members not seen since tracking began, and
    // imported biodatas (no real account behind them), fall back to their last biodata update
    lastActiveAt: (isImportedEmail(profile.user.email) ? null : profile.user.lastActiveAt) ?? profile.updatedAt,
    // How well this biodata meets the viewer's expected partner, point by point (free for every member)
    matchScore: null as number | null,
    matchBreakdown: null as MatchBreakdown | null,
    // The viewer's own expectations, so the page can say "you want 22-28, they are 25"
    matchExpectations: null as PartnerExpectations | null,
    // And the other way round: how well the viewer meets this biodata's expectations
    theirMatchScore: null as number | null,
    // Why there's no score: the page invites the visitor to log in or to create their own biodata
    matchHint: null as 'LOGIN' | 'NO_BIODATA' | 'NO_EXPECTATIONS' | null,
    // A paid connection whose numbers can still be reported as fake (once per connection)
    canReportFakeContact: false,
    approvedAt: profile.approvedAt,
    createdAt: profile.createdAt,
    // Lets the page hide proposal/favorite/report buttons on the viewer's own biodata
    isOwn: session?.user?.id === profile.userId,
    // Only sent to the owner, so the page can say the biodata isn't public yet
    status: session?.user?.id === profile.userId ? profile.status : null,
    isVisible: session?.user?.id === profile.userId ? profile.isVisible : null,
    // NEVER include phoneNumber, guardianPhone or contactEmail unless authorized
    phoneNumber: null as string | null,
    guardianPhone: null as string | null,
    contactEmail: null as string | null,
    // Imported biodata: contact is free (no connection or credit), but only for logged-in members who have
    // submitted their own biodata. It doesn't need to be approved yet, just submitted.
    freeContact: isImportedEmail(profile.user.email),
    // Set for a logged-in viewer of an imported biodata who hasn't submitted a biodata of their own yet
    needsBiodata: false,
  };

  // Server-side only. Contact numbers are revealed when the viewer sent (paid for) a connection to this
  // biodata, or received one from it and accepted. Imported biodatas are free for logged-in users who have
  // submitted their own biodata.
  if (session?.user?.id && !safeProfile.isOwn) {
    if (safeProfile.freeContact) {
      // A draft (never submitted) or a rejected/suspended biodata doesn't qualify
      const ownBiodata = await prisma.profile.findFirst({
        where: {
          userId: session.user.id,
          status: { in: [ProfileStatus.PENDING_APPROVAL, ProfileStatus.APPROVED] },
        },
        select: { id: true },
      });
      safeProfile.needsBiodata = !ownBiodata;
    }

    const connection = safeProfile.freeContact
      ? null
      : await prisma.connection.findFirst({
          where: {
            OR: [
              // The sender paid a credit for this contact, so it's theirs straight away (even if later declined)
              { senderId: session.user.id, receiverProfileId: profile.id },
              // The receiver didn't pay; they see the sender's contact only after accepting
              { receiverId: session.user.id, senderProfileId: profile.id, status: ConnectionStatus.ACCEPTED },
            ],
          },
          select: { id: true, senderId: true, creditSpent: true },
        });

    if (connection && connection.senderId === session.user.id && connection.creditSpent > 0) {
      const reported = await prisma.report.findFirst({ where: { connectionId: connection.id }, select: { id: true } });
      safeProfile.canReportFakeContact = !reported;
    }

    if ((safeProfile.freeContact && !safeProfile.needsBiodata) || connection) {
      safeProfile.displayName = profile.displayName;
      safeProfile.phoneNumber = profile.phoneNumber;
      safeProfile.guardianPhone = profile.guardianPhone;
      // No separate contact email given: fall back to the account email (imported accounts only have a placeholder)
      safeProfile.contactEmail = profile.contactEmail || (safeProfile.freeContact ? null : profile.user.email);
    }
  }

  const viewer = session?.user?.id ? { id: session.user.id, role: session.user.role } : null;
  if (profile.photos.length > 0) {
    safeProfile.photoAccess = await getPhotoAccess(viewer, profile);
  }

  if (!viewer) safeProfile.matchHint = 'LOGIN';
  if (viewer && !safeProfile.isOwn && viewer.role !== 'ADMIN') {
    const own = await prisma.profile.findUnique({ where: { userId: viewer.id }, select: MATCH_SELECT });
    if (!own) safeProfile.matchHint = 'NO_BIODATA';
    else {
      if (!hasExpectations(own)) safeProfile.matchHint = 'NO_EXPECTATIONS';
      const mine = expectationScore(own, profile);
      if (mine) {
        safeProfile.matchScore = mine.score;
        safeProfile.matchBreakdown = mine.breakdown;
        safeProfile.matchExpectations = {
          partnerAgeMin: own.partnerAgeMin, partnerAgeMax: own.partnerAgeMax,
          partnerHeightMin: own.partnerHeightMin, partnerHeightMax: own.partnerHeightMax,
          partnerEducation: own.partnerEducation, partnerMaritalStatuses: own.partnerMaritalStatuses,
          partnerDivisions: own.partnerDivisions, partnerPrayer: own.partnerPrayer, partnerMazhab: own.partnerMazhab,
        };
      }
      safeProfile.theirMatchScore = expectationScore(profile, own)?.score ?? null;
    }
  }

  return NextResponse.json({ profile: safeProfile });
}
