// Server-only. Deliberately NOT a 'use server' file: these helpers take a user id on trust, so they must never
// become server actions the browser could call. Callers pass the id from their own session.
import { cache } from 'react';
import { ConnectionStatus, PhotoVisibility } from '@prisma/client';
import { prisma } from './prisma';

/**
 * A "paid member": has completed at least one credit purchase. Unlocks the full "who viewed me" list,
 * PUBLIC photos on every biodata.
 */
export const hasPurchased = cache(async (userId: string) => {
  const purchase = await prisma.payment.findFirst({
    where: { userId, status: 'COMPLETED' },
    select: { id: true },
  });
  return !!purchase;
});

/**
 * Why a viewer can or can't see a biodata's photos.
 * - ALLOWED: the real photos
 * - LOGIN: logged out
 * - NEEDS_PURCHASE: PUBLIC photos, viewer hasn't bought credits or connected with this biodata
 * - NEEDS_REQUEST / REQUEST_PENDING / REQUEST_REJECTED: PRIVATE photos, by the state of the viewer's photo request
 */
export type PhotoAccess = 'ALLOWED' | 'LOGIN' | 'NEEDS_PURCHASE' | 'NEEDS_REQUEST' | 'REQUEST_PENDING' | 'REQUEST_REJECTED';

export interface PhotoOwner {
  id: string; // profile id
  userId: string;
  photoVisibility: PhotoVisibility;
}

/**
 * The single source of truth for photo access, used by /api/photo (which serves the image bytes) and by the
 * pages (which only show a lock and the right button). The image route never trusts the page.
 */
export async function getPhotoAccess(
  viewer: { id: string; role?: string | null } | null | undefined,
  owner: PhotoOwner
): Promise<PhotoAccess> {
  if (!viewer?.id) return 'LOGIN';
  if (viewer.id === owner.userId || viewer.role === 'ADMIN') return 'ALLOWED';

  if (owner.photoVisibility === PhotoVisibility.PUBLIC) {
    if (await hasPurchased(viewer.id)) return 'ALLOWED';
    // Paid to connect with this biodata (sender), or accepted a request from it (receiver)
    const connection = await prisma.connection.findFirst({
      where: {
        OR: [
          { senderId: viewer.id, receiverProfileId: owner.id },
          { receiverId: viewer.id, senderProfileId: owner.id, status: ConnectionStatus.ACCEPTED },
        ],
      },
      select: { id: true },
    });
    return connection ? 'ALLOWED' : 'NEEDS_PURCHASE';
  }

  // PRIVATE: only with the owner's consent, given by approving a photo request or by connecting themselves
  const [request, ownerConsented] = await Promise.all([
    prisma.photoRequest.findUnique({
      where: { requesterId_profileId: { requesterId: viewer.id, profileId: owner.id } },
      select: { status: true },
    }),
    prisma.connection.findFirst({
      where: {
        OR: [
          // The owner sent this viewer a request themselves
          { senderId: owner.userId, receiverId: viewer.id },
          // The owner accepted this viewer's request
          { senderId: viewer.id, receiverId: owner.userId, status: ConnectionStatus.ACCEPTED },
        ],
      },
      select: { id: true },
    }),
  ]);
  if (request?.status === ConnectionStatus.ACCEPTED || ownerConsented) return 'ALLOWED';
  if (request?.status === ConnectionStatus.PENDING) return 'REQUEST_PENDING';
  if (request?.status === ConnectionStatus.REJECTED) return 'REQUEST_REJECTED';
  return 'NEEDS_REQUEST';
}
