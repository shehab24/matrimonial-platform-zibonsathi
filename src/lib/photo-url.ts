// Client-safe photo helpers (photo-storage.ts is server-only: it uses the filesystem and sharp)

/**
 * Photo src for an <img>. Every stored photo URL is /api/photo/<id>, which sends the real photo only to viewers
 * allowed to see it and a blurred copy to everyone else. Cards ask for the small square, the biodata page for the full photo.
 */
export const photoSrc = (url: string, size: 'thumb' | 'full' = 'full') => (size === 'thumb' ? `${url}?s=thumb` : url);
