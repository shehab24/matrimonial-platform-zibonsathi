'use server';

import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { actionError } from '@/lib/action-error';
import { notify } from '@/lib/notifications';
import { ConnectionStatus, ProfileStatus } from '@prisma/client';
import { isImportedEmail } from '@/lib/imported-biodata';

export async function sendConnectionRequest(receiverProfileId: string) {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: await actionError('notAuthorized') };
  }

  try {
    const senderProfile = await prisma.profile.findUnique({
      where: { userId: session.user.id },
    });

    if (!senderProfile) {
      return { success: false, error: await actionError('ownProfileNotFound') };
    }

    // Removed: approval requirement - any user with a profile can send connection requests

    const receiverProfile = await prisma.profile.findUnique({
      where: { id: receiverProfileId },
      include: { user: { select: { email: true } } },
    });

    if (!receiverProfile || receiverProfile.status !== ProfileStatus.APPROVED || !receiverProfile.isVisible) {
      return { success: false, error: await actionError('recipientNotFound') };
    }

    // Imported biodatas have no real account to accept a request; their contact is free instead
    if (isImportedEmail(receiverProfile.user.email)) {
      return { success: false, error: await actionError('importedNoConnection') };
    }

    if (receiverProfile.userId === session.user.id) {
      return { success: false, error: await actionError('cannotConnectSelf') };
    }

    // Check existing connection
    const existingConnection = await prisma.connection.findFirst({
      where: {
        OR: [
          { senderId: session.user.id, receiverId: receiverProfile.userId },
          { senderId: receiverProfile.userId, receiverId: session.user.id },
        ],
      },
    });

    if (existingConnection) {
      return { success: false, error: await actionError('connectionExists') };
    }

    const result = await prisma.$transaction(async (tx) => {
      // Conditional decrement is atomic, so parallel requests can't spend the same credit twice
      const debited = await tx.creditBalance.updateMany({
        where: { userId: session.user.id, balance: { gte: 1 } },
        data: { balance: { decrement: 1 } },
      });

      if (debited.count === 0) {
        throw new Error('INSUFFICIENT_CREDITS');
      }

      const updatedBalance = await tx.creditBalance.findUniqueOrThrow({
        where: { userId: session.user.id },
      });

      const connection = await tx.connection.create({
        data: {
          senderId: session.user.id,
          receiverId: receiverProfile.userId,
          senderProfileId: senderProfile.id,
          receiverProfileId: receiverProfile.id,
          creditSpent: 1,
        },
      });

      await tx.creditLedger.create({
        data: {
          userId: session.user.id,
          type: 'DEDUCTION',
          amount: -1,
          balanceBefore: updatedBalance.balance + 1,
          balanceAfter: updatedBalance.balance,
          connectionId: connection.id,
          note: 'যোগাযোগ তথ্য দেখা হয়েছে',
        },
      });

      return connection;
    });

    await notify(receiverProfile.userId, 'CONNECTION_REQUEST', senderProfile.id);

    return { success: true, connection: result };
  } catch (error: unknown) {
    // Only surface the known credit error; anything else gets a generic message
    const insufficientCredits = error instanceof Error && error.message === 'INSUFFICIENT_CREDITS';
    if (!insufficientCredits) console.error('sendConnectionRequest error:', error);
    return {
      success: false,
      error: await actionError(insufficientCredits ? 'insufficientCredits' : 'connectionFailed'),
      insufficientCredits,
    };
  }
}

export async function respondToConnection(
  connectionId: string,
  action: 'ACCEPT' | 'REJECT'
) {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: await actionError('notAuthorized') };
  }

  try {
    const connection = await prisma.connection.findUnique({
      where: { id: connectionId },
    });

    if (!connection) {
      return { success: false, error: await actionError('connectionNotFound') };
    }

    if (connection.receiverId !== session.user.id) {
      return { success: false, error: await actionError('onlyRecipient') };
    }

    if (connection.status !== ConnectionStatus.PENDING) {
      return { success: false, error: await actionError('alreadyProcessed') };
    }

    const updated = await prisma.connection.update({
      where: { id: connectionId },
      data: {
        status: action === 'ACCEPT' ? ConnectionStatus.ACCEPTED : ConnectionStatus.REJECTED,
      },
    });

    await notify(
      connection.senderId,
      action === 'ACCEPT' ? 'CONNECTION_ACCEPTED' : 'CONNECTION_REJECTED',
      connection.receiverProfileId
    );

    return { success: true, connection: updated };
  } catch (error) {
    console.error('respondToConnection error:', error);
    return { success: false, error: await actionError('respondFailed') };
  }
}

export async function getMyConnections() {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: await actionError('notAuthorized') };
  }

  try {
    const sent = await prisma.connection.findMany({
      where: { senderId: session.user.id },
      include: {
        receiverProfile: {
          select: {
            id: true,
            oderId: true,
            displayName: true,
            dateOfBirth: true,
            gender: true,
            maritalStatus: true,
            division: true,
            district: true,
            education: true,
            occupation: true,
            photos: { where: { status: 'APPROVED' }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], take: 1 },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const received = await prisma.connection.findMany({
      where: { receiverId: session.user.id },
      include: {
        senderProfile: {
          select: {
            id: true,
            oderId: true,
            displayName: true,
            dateOfBirth: true,
            gender: true,
            maritalStatus: true,
            division: true,
            district: true,
            education: true,
            occupation: true,
            photos: { where: { status: 'APPROVED' }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], take: 1 },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return { success: true, sent, received };
  } catch (error) {
    console.error('getMyConnections error:', error);
    return { success: false, error: await actionError('connectionsLoadFailed') };
  }
}

export async function getContactInfo(profileId: string) {
  const session = await auth();
  if (!session?.user?.id) {
    return { authorized: false, error: await actionError('notAuthorized') };
  }

  try {
    const profile = await prisma.profile.findUnique({
      where: { id: profileId },
      include: { user: { select: { email: true } } },
    });

    if (!profile) {
      return { authorized: false, error: await actionError('profileNotFound') };
    }

    // CRITICAL: server-side only check
    const connection = await prisma.connection.findFirst({
      where: {
        OR: [
          // Paid by the sender, so revealed immediately; the receiver sees it once they accept
          { senderId: session.user.id, receiverProfileId: profileId },
          { receiverId: session.user.id, senderProfileId: profileId, status: ConnectionStatus.ACCEPTED },
        ],
      },
    });

    if (!connection) {
      return { authorized: false };
    }

    return {
      authorized: true,
      displayName: profile.displayName,
      // Contact numbers are what a connection pays for, so both are always shown
      phoneNumber: profile.phoneNumber,
      guardianPhone: profile.guardianPhone,
      // Fall back to the account email; imported accounts only have a placeholder one
      contactEmail: profile.contactEmail || (isImportedEmail(profile.user.email) ? null : profile.user.email),
    };
  } catch (error) {
    console.error('getContactInfo error:', error);
    return { authorized: false, error: await actionError('contactLoadFailed') };
  }
}

export async function checkConnectionStatus(profileId: string) {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: true, status: null };
  }

  try {
    // First get the profile to find the user ID
    const profile = await prisma.profile.findUnique({
      where: { id: profileId },
      select: { userId: true },
    });

    if (!profile) {
      return { success: true, status: null };
    }

    const [connection, credit] = await Promise.all([
      prisma.connection.findFirst({
        where: {
          OR: [
            { senderId: session.user.id, receiverId: profile.userId },
            { senderId: profile.userId, receiverId: session.user.id },
          ],
        },
        select: { status: true },
      }),
      prisma.creditBalance.findUnique({ where: { userId: session.user.id }, select: { balance: true } }),
    ]);

    return {
      success: true,
      status: connection?.status || null,
      // Lets the biodata page send members without credits straight to the credits page
      creditBalance: credit?.balance ?? 0,
    };
  } catch (error) {
    console.error('checkConnectionStatus error:', error);
    return { success: false, status: null };
  }
}
