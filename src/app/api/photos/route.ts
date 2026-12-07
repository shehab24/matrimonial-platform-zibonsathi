import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { actionError } from '@/lib/action-error';
import { MAX_PHOTOS, MAX_PHOTO_BYTES } from '@/lib/constants';
import { deletePhotoFiles, newPhotoId, photoUrl, savePhoto } from '@/lib/photo-storage';
import { notifyPhotoUploaded } from '@/lib/telegram-notify';

/** Upload one photo to the member's own biodata (multipart field "photo"). A route, not a server action, because of the file size. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: await actionError('notAuthorized') }, { status: 401 });
  }

  const profile = await prisma.profile.findUnique({
    where: { userId: session.user.id },
    select: { id: true, oderId: true, _count: { select: { photos: true } } },
  });
  if (!profile) {
    return NextResponse.json({ error: await actionError('photoNeedsBiodata') }, { status: 400 });
  }
  if (profile._count.photos >= MAX_PHOTOS) {
    return NextResponse.json({ error: await actionError('photoLimit') }, { status: 400 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get('photo');
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: await actionError('photoInvalid') }, { status: 400 });
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return NextResponse.json({ error: await actionError('photoTooLarge') }, { status: 400 });
  }

  const id = newPhotoId();
  try {
    await savePhoto(id, Buffer.from(await file.arrayBuffer()));
  } catch (error) {
    // Not an image we accept (or a corrupt one); nothing worth logging for UNSUPPORTED_IMAGE
    if (!(error instanceof Error && error.message === 'UNSUPPORTED_IMAGE')) console.error('photo process error:', error);
    await deletePhotoFiles([id]);
    return NextResponse.json({ error: await actionError('photoInvalid') }, { status: 400 });
  }

  try {
    const photo = await prisma.$transaction(async (tx) => {
      // Re-count inside the transaction so two parallel uploads can't pass the limit
      const count = await tx.profilePhoto.count({ where: { profileId: profile.id } });
      if (count >= MAX_PHOTOS) throw new Error('PHOTO_LIMIT');
      return tx.profilePhoto.create({
        data: { id, profileId: profile.id, url: photoUrl(id), isPrimary: count === 0 },
        select: { id: true, url: true, isPrimary: true },
      });
    });
    
    // Send Telegram notification to admin (fire-and-forget)
    if (profile.oderId) {
      notifyPhotoUploaded(profile.oderId).catch(console.error);
    }
    
    return NextResponse.json({ photo });
  } catch (error) {
    await deletePhotoFiles([id]);
    const limit = error instanceof Error && error.message === 'PHOTO_LIMIT';
    if (!limit) console.error('photo save error:', error);
    return NextResponse.json({ error: await actionError(limit ? 'photoLimit' : 'photoUploadFailed') }, { status: 400 });
  }
}
