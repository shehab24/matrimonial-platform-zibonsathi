import { NextRequest, NextResponse } from 'next/server';
import { PhotoStatus, ProfileStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getPhotoAccess } from '@/lib/access';
import { readPhoto } from '@/lib/photo-storage';

/**
 * Serves a biodata photo. Access is checked on every request against the viewer's own session, so copying
 * this URL out of the page, or guessing one, gets nothing more than the viewer may already see: members who
 * may not see the photo always receive the blurred copy, never the original.
 * ?s=thumb gives the small square used on cards.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const size = req.nextUrl.searchParams.get('s') === 'thumb' ? 'thumb' : 'full';

  const photo = await prisma.profilePhoto.findUnique({
    where: { id },
    select: { id: true, status: true, profile: { select: { id: true, userId: true, photoVisibility: true, status: true, isVisible: true } } },
  });
  if (!photo) return new NextResponse(null, { status: 404 });

  const session = await auth();
  const viewer = session?.user?.id ? { id: session.user.id, role: session.user.role } : null;
  const { profile } = photo;
  const privileged = viewer && (viewer.id === profile.userId || viewer.role === 'ADMIN');
  // Hidden or unpublished biodatas show nothing to anyone but the owner and admins, not even blurred
  // Photos waiting for (or refused by) an admin don't exist for anyone else either
  if (!privileged && (photo.status !== PhotoStatus.APPROVED || profile.status !== ProfileStatus.APPROVED || !profile.isVisible)) {
    return new NextResponse(null, { status: 404 });
  }

  const access = await getPhotoAccess(viewer, profile);
  const bytes = await readPhoto(photo.id, access === 'ALLOWED' ? size : 'blur');
  if (!bytes) return new NextResponse(null, { status: 404 });

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/webp',
      // What a viewer gets depends on who they are and changes once they pay or are approved: never cache it
      // in a shared cache, and don't let the browser keep a blurred copy after access is granted
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
}
