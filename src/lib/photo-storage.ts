// Server-only. Biodata photos live on the server's disk (UPLOAD_DIR, a Docker volume in production), never under
// /public: they are only ever served through /api/photo/[id], which checks who is asking.
import { mkdir, readFile, rm, writeFile } from 'fs/promises';
import path from 'path';
import { randomBytes } from 'crypto';
import sharp from 'sharp';

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
const PHOTO_DIR = path.join(UPLOAD_DIR, 'photos');

/**
 * full: up to 1080px, for the biodata page
 * thumb: 320px square, for cards
 * blur: a 24px copy blown up and blurred, sent instead of either when the viewer may not see the photo.
 *       Nothing recognisable survives at 24px, so there is no way to sharpen it back.
 */
export const PHOTO_VARIANTS = ['full', 'thumb', 'blur'] as const;
export type PhotoVariant = (typeof PHOTO_VARIANTS)[number];

export const newPhotoId = () => randomBytes(12).toString('hex');

function variantPath(id: string, variant: PhotoVariant) {
  // IDs come from our own database, but never let one reach the filesystem unchecked
  if (!/^[a-z0-9]{8,40}$/i.test(id)) throw new Error('Invalid photo id');
  return path.join(PHOTO_DIR, `${id}-${variant}.webp`);
}

/** The URL stored on a ProfilePhoto row; the route behind it decides what each viewer gets */
export const photoUrl = (id: string) => `/api/photo/${id}`;

/**
 * Check an upload is a real image and write its three variants. EXIF (including GPS location) is dropped:
 * sharp strips metadata unless asked to keep it. Throws on anything that isn't a JPEG, PNG or WebP image.
 */
export async function savePhoto(id: string, input: Buffer) {
  const image = sharp(input, { limitInputPixels: 50_000_000, failOn: 'error' });
  const meta = await image.metadata();
  if (!meta.format || !['jpeg', 'png', 'webp'].includes(meta.format)) throw new Error('UNSUPPORTED_IMAGE');

  const base = image.rotate(); // apply the phone's EXIF orientation before it is stripped
  const [full, thumb, tiny] = await Promise.all([
    base.clone().resize(1080, 1080, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(),
    base.clone().resize(320, 320, { fit: 'cover', position: 'attention' }).webp({ quality: 75 }).toBuffer(),
    base.clone().resize(24, 24, { fit: 'cover' }).png().toBuffer(),
  ]);
  const blur = await sharp(tiny).resize(320, 320).blur(12).webp({ quality: 60 }).toBuffer();

  await mkdir(PHOTO_DIR, { recursive: true });
  await Promise.all([
    writeFile(variantPath(id, 'full'), full),
    writeFile(variantPath(id, 'thumb'), thumb),
    writeFile(variantPath(id, 'blur'), blur),
  ]);
}

export async function readPhoto(id: string, variant: PhotoVariant): Promise<Buffer | null> {
  try {
    return await readFile(variantPath(id, variant));
  } catch {
    return null;
  }
}

/** Remove every variant of these photos. Never throws: a leftover file must not break the action that deleted the row. */
export async function deletePhotoFiles(ids: string[]) {
  await Promise.all(
    ids.flatMap(id =>
      PHOTO_VARIANTS.map(v => {
        try {
          return rm(variantPath(id, v), { force: true }).catch(error => console.error('photo delete error:', id, error));
        } catch {
          return Promise.resolve(); // not one of our ids: nothing on disk to remove
        }
      })
    )
  );
}

