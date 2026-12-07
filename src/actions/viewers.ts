'use server';

import { ProfileStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { actionError } from '@/lib/action-error';
import { hasPurchased } from '@/lib/access';

const WEEK = 7 * 24 * 60 * 60 * 1000;

/**
 * "Who viewed my biodata". Everyone gets the counts; only paid members (or admins) get who the viewers are.
 * For everyone else the list is built here with nothing but each viewer's gender, so there is no biodata no.,
 * id or photo URL in the page for anyone to dig out.
 */
export async function getMyViewers() {
  const session = await auth();
  if (!session?.user?.id) return { success: false as const, error: await actionError('notAuthorized') };

  try {
    const profile = await prisma.profile.findUnique({ where: { userId: session.user.id }, select: { id: true } });
    if (!profile) return { success: true as const, hasProfile: false as const };

    const since = new Date(Date.now() - WEEK);
    const [total, thisWeek, paid] = await Promise.all([
      prisma.recentlyViewed.count({ where: { profileId: profile.id } }),
      prisma.recentlyViewed.count({ where: { profileId: profile.id, viewedAt: { gte: since } } }),
      session.user.role === 'ADMIN' ? Promise.resolve(true) : hasPurchased(session.user.id),
    ]);

    const views = await prisma.recentlyViewed.findMany({
      where: { profileId: profile.id },
      orderBy: { viewedAt: 'desc' },
      take: paid ? 100 : 6,
      select: {
        viewedAt: true,
        user: {
          select: {
            profile: {
              select: {
                id: true, oderId: true, gender: true, dateOfBirth: true, district: true, division: true,
                occupation: true, maritalStatus: true, status: true, isVisible: true,
                photos: { where: { status: 'APPROVED' }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], take: 1, select: { url: true } },
              },
            },
          },
        },
      },
    });

    if (!paid) {
      return {
        success: true as const,
        hasProfile: true as const,
        locked: true as const,
        total,
        thisWeek,
        previews: views.map(v => ({ gender: v.user.profile?.gender ?? null })),
      };
    }

    return {
      success: true as const,
      hasProfile: true as const,
      locked: false as const,
      total,
      thisWeek,
      viewers: views.map(v => {
        const p = v.user.profile;
        // Viewers without a published biodata are listed, but there is nothing of theirs to open
        const published = p && p.status === ProfileStatus.APPROVED && p.isVisible;
        return {
          viewedAt: v.viewedAt,
          profile: published
            ? {
                id: p.id, oderId: p.oderId, gender: p.gender, dateOfBirth: p.dateOfBirth, district: p.district,
                division: p.division, occupation: p.occupation, maritalStatus: p.maritalStatus, photos: p.photos,
              }
            : null,
          gender: p?.gender ?? null,
        };
      }),
    };
  } catch (error) {
    console.error('getMyViewers error:', error);
    return { success: false as const, error: await actionError('viewersLoadFailed') };
  }
}
