'use server';

import { ConnectionStatus, PhotoVisibility, ProfileStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { actionError } from '@/lib/action-error';
import { notify } from '@/lib/notifications';
import { deletePhotoFiles } from '@/lib/photo-storage';
import { PHOTO_VISIBILITIES } from '@/lib/constants';

async function myProfile() {
  const session = await auth();
  if (!session?.user?.id) return null;
  return prisma.profile.findUnique({
    where: { userId: session.user.id },
    select: { id: true, userId: true, photoVisibility: true },
  });
}

/** The member's own photos and privacy setting, for the photo manager */
export async function getMyPhotos() {
  const profile = await myProfile();
  if (!profile) return { success: false as const, error: await actionError('photoNeedsBiodata') };
  const [photos, pendingRequests] = await Promise.all([
    prisma.profilePhoto.findMany({
      where: { profileId: profile.id },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
      select: { id: true, url: true, isPrimary: true, status: true },
    }),
    prisma.photoRequest.count({ where: { profileId: profile.id, status: ConnectionStatus.PENDING } }),
  ]);
  return { success: true as const, photos, visibility: profile.photoVisibility, pendingRequests };
}

export async function deletePhoto(photoId: string) {
  const profile = await myProfile();
  if (!profile) return { success: false, error: await actionError('notAuthorized') };
  try {
    const photo = await prisma.profilePhoto.findFirst({ where: { id: photoId, profileId: profile.id } });
    if (!photo) return { success: false, error: await actionError('photoNotFound') };

    await prisma.$transaction(async (tx) => {
      await tx.profilePhoto.delete({ where: { id: photo.id } });
      // Deleting the main photo promotes the oldest remaining one
      if (photo.isPrimary) {
        const next = await tx.profilePhoto.findFirst({ where: { profileId: profile.id }, orderBy: { createdAt: 'asc' } });
        if (next) await tx.profilePhoto.update({ where: { id: next.id }, data: { isPrimary: true } });
      }
    });
    await deletePhotoFiles([photo.id]);
    return { success: true };
  } catch (error) {
    console.error('deletePhoto error:', error);
    return { success: false, error: await actionError('photoUpdateFailed') };
  }
}

export async function setPrimaryPhoto(photoId: string) {
  const profile = await myProfile();
  if (!profile) return { success: false, error: await actionError('notAuthorized') };
  try {
    const photo = await prisma.profilePhoto.findFirst({ where: { id: photoId, profileId: profile.id }, select: { id: true } });
    if (!photo) return { success: false, error: await actionError('photoNotFound') };
    await prisma.$transaction([
      prisma.profilePhoto.updateMany({ where: { profileId: profile.id }, data: { isPrimary: false } }),
      prisma.profilePhoto.update({ where: { id: photo.id }, data: { isPrimary: true } }),
    ]);
    return { success: true };
  } catch (error) {
    console.error('setPrimaryPhoto error:', error);
    return { success: false, error: await actionError('photoUpdateFailed') };
  }
}

export async function setPhotoVisibility(visibility: string) {
  const profile = await myProfile();
  if (!profile) return { success: false, error: await actionError('notAuthorized') };
  if (!(PHOTO_VISIBILITIES as readonly string[]).includes(visibility)) {
    return { success: false, error: await actionError('photoUpdateFailed') };
  }
  try {
    await prisma.profile.update({ where: { id: profile.id }, data: { photoVisibility: visibility as PhotoVisibility } });
    return { success: true };
  } catch (error) {
    console.error('setPhotoVisibility error:', error);
    return { success: false, error: await actionError('photoUpdateFailed') };
  }
}

/** Ask to see a biodata's PRIVATE photos. Needs a submitted biodata of one's own, so owners know who is asking. */
export async function requestPhotoAccess(profileId: string) {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: await actionError('loginRequired') };

  try {
    const [target, own] = await Promise.all([
      prisma.profile.findUnique({
        where: { id: profileId },
        select: { id: true, userId: true, status: true, isVisible: true, photoVisibility: true, _count: { select: { photos: true } } },
      }),
      prisma.profile.findFirst({
        where: { userId: session.user.id, status: { in: [ProfileStatus.PENDING_APPROVAL, ProfileStatus.APPROVED] } },
        select: { id: true },
      }),
    ]);
    if (!target || target.status !== ProfileStatus.APPROVED || !target.isVisible || target._count.photos === 0) {
      return { success: false, error: await actionError('profileNotFound') };
    }
    if (target.userId === session.user.id) return { success: false, error: await actionError('photoRequestSelf') };
    if (target.photoVisibility !== PhotoVisibility.PRIVATE) return { success: false, error: await actionError('photoRequestNotNeeded') };
    if (!own) return { success: false, error: await actionError('photoRequestNeedsBiodata') };

    const existing = await prisma.photoRequest.findUnique({
      where: { requesterId_profileId: { requesterId: session.user.id, profileId: target.id } },
      select: { status: true },
    });
    // One request per pair: a declined request stays declined, so owners aren't asked again and again
    if (existing) return { success: false, error: await actionError('photoRequestExists') };

    await prisma.photoRequest.create({
      data: { requesterId: session.user.id, ownerId: target.userId, profileId: target.id },
    });
    await notify(target.userId, 'PHOTO_REQUEST', own.id);
    return { success: true };
  } catch (error) {
    console.error('requestPhotoAccess error:', error);
    return { success: false, error: await actionError('photoRequestFailed') };
  }
}

/** Requests to see the member's private photos, newest first, identified by biodata no. only */
export async function getPhotoRequests() {
  const session = await auth();
  if (!session?.user?.id) return { success: false as const, error: await actionError('notAuthorized') };
  try {
    const requests = await prisma.photoRequest.findMany({
      where: { ownerId: session.user.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        status: true,
        createdAt: true,
        requester: {
          select: {
            profile: {
              select: {
                id: true, oderId: true, gender: true, dateOfBirth: true, district: true, division: true,
                occupation: true, status: true,
                photos: { where: { isPrimary: true }, take: 1, select: { url: true } },
              },
            },
          },
        },
      },
    });
    return {
      success: true as const,
      requests: requests.map(r => ({ id: r.id, status: r.status, createdAt: r.createdAt, profile: r.requester.profile })),
    };
  } catch (error) {
    console.error('getPhotoRequests error:', error);
    return { success: false as const, error: await actionError('photoRequestFailed') };
  }
}

export async function respondPhotoRequest(requestId: string, action: 'ACCEPT' | 'REJECT') {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: await actionError('notAuthorized') };
  try {
    const request = await prisma.photoRequest.findUnique({ where: { id: requestId } });
    if (!request || request.ownerId !== session.user.id) return { success: false, error: await actionError('photoRequestNotFound') };
    // A pending request can be approved or declined; an approved one can later be withdrawn (declined)
    const allowed = request.status === ConnectionStatus.PENDING || (action === 'REJECT' && request.status === ConnectionStatus.ACCEPTED);
    if (!allowed) return { success: false, error: await actionError('alreadyProcessed') };

    await prisma.photoRequest.update({
      where: { id: request.id },
      data: { status: action === 'ACCEPT' ? ConnectionStatus.ACCEPTED : ConnectionStatus.REJECTED },
    });
    // Only approvals are announced; a quiet decline is kinder
    if (action === 'ACCEPT') await notify(request.requesterId, 'PHOTO_REQUEST_APPROVED', request.profileId);
    return { success: true };
  } catch (error) {
    console.error('respondPhotoRequest error:', error);
    return { success: false, error: await actionError('respondFailed') };
  }
}
