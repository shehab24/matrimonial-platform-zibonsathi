'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Camera, Globe, Loader2, Lock, Star, Trash2, ImagePlus, Inbox } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { photoSrc } from '@/lib/photo-url';
import { MAX_PHOTOS, MAX_PHOTO_BYTES } from '@/lib/constants';
import { deletePhoto, getMyPhotos, setPhotoVisibility, setPrimaryPhoto } from '@/actions/photo';

type Photo = { id: string; url: string; isPrimary: boolean; status: 'PENDING' | 'APPROVED' | 'REJECTED' };

/** Upload, order and delete biodata photos, and choose who may see them */
export function PhotoManager({ refreshKey }: { refreshKey?: unknown }) {
  const t = useTranslations('photos');
  const tc = useTranslations('common');
  const inputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [visibility, setVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [pendingRequests, setPendingRequests] = useState(0);
  const [needsBiodata, setNeedsBiodata] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const apply = useCallback((result: Awaited<ReturnType<typeof getMyPhotos>>) => {
    if (result.success) {
      setPhotos(result.photos);
      setVisibility(result.visibility);
      setPendingRequests(result.pendingRequests);
      setNeedsBiodata(false);
    } else {
      setNeedsBiodata(true);
    }
    setLoading(false);
  }, []);

  const load = useCallback(async () => apply(await getMyPhotos()), [apply]);

  // Reload when the biodata is first saved, so the uploader appears without a page refresh
  useEffect(() => { getMyPhotos().then(apply); }, [apply, refreshKey]);

  const fail = (description?: string) => toast({ variant: 'destructive', title: tc('error'), description });

  const upload = async (file: File) => {
    if (file.size > MAX_PHOTO_BYTES) return fail(t('tooLarge'));
    setBusy('upload');
    const body = new FormData();
    body.append('photo', file);
    try {
      const res = await fetch('/api/photos', { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) fail(data.error);
      else toast({ variant: 'success', title: t('uploaded') });
    } catch {
      fail(t('uploadFailed'));
    }
    await load();
    setBusy(null);
  };

  const run = async (key: string, action: () => Promise<{ success: boolean; error?: string }>) => {
    setBusy(key);
    const result = await action();
    if (!result.success) fail(result.error);
    await load();
    setBusy(null);
  };

  const changeVisibility = (v: 'PUBLIC' | 'PRIVATE') => {
    if (v === visibility) return;
    run('visibility', () => setPhotoVisibility(v));
  };

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Camera className="h-5 w-5 text-green-700" /> {t('title')}</CardTitle>
        <p className="text-sm text-gray-500">{t('subtitle', { max: MAX_PHOTOS })}</p>
      </CardHeader>
      <CardContent className="space-y-5">
        {loading ? (
          <div className="py-6 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-green-700" /></div>
        ) : needsBiodata ? (
          <p className="rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-600">{t('saveFirst')}</p>
        ) : (
          <>
            {/* Who can see */}
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                { value: 'PUBLIC', icon: Globe, title: t('public'), body: t('publicBody') },
                { value: 'PRIVATE', icon: Lock, title: t('private'), body: t('privateBody') },
              ] as const).map(({ value, icon: Icon, title, body }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => changeVisibility(value)}
                  disabled={busy !== null}
                  aria-pressed={visibility === value}
                  className={cn(
                    'rounded-xl border p-4 text-left transition-colors disabled:opacity-60',
                    visibility === value ? 'border-green-600 bg-green-50 ring-1 ring-green-600' : 'border-gray-200 hover:border-green-300'
                  )}
                >
                  <span className="flex items-center gap-2 font-semibold text-gray-900">
                    <Icon className="h-4 w-4 text-green-700" /> {title}
                  </span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-gray-600">{body}</span>
                </button>
              ))}
            </div>

            {visibility === 'PRIVATE' && pendingRequests > 0 && (
              <Link href="/photo-requests" className="flex items-center gap-2 rounded-lg bg-blue-50 px-4 py-3 text-sm font-medium text-blue-800 hover:bg-blue-100">
                <Inbox className="h-4 w-4" /> {t('pendingRequests', { count: pendingRequests })}
              </Link>
            )}

            {/* Photos */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map(photo => (
                <div key={photo.id} className="group relative overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photoSrc(photo.url, 'thumb')} alt="" className="aspect-square w-full object-cover" />
                  <span className="absolute left-2 top-2 flex flex-wrap gap-1">
                    {photo.isPrimary && (
                      <span className="rounded-full bg-green-700 px-2 py-0.5 text-[11px] font-semibold text-white">{t('main')}</span>
                    )}
                    {photo.status !== 'APPROVED' && (
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold text-white', photo.status === 'PENDING' ? 'bg-amber-500' : 'bg-rose-600')}>
                        {t(photo.status === 'PENDING' ? 'statusPending' : 'statusRejected')}
                      </span>
                    )}
                  </span>
                  <div className="absolute inset-x-0 bottom-0 flex gap-1 bg-gradient-to-t from-black/60 to-transparent p-2">
                    {!photo.isPrimary && (
                      <Button size="sm" variant="secondary" className="h-8 flex-1 px-2 text-xs" disabled={busy !== null}
                        onClick={() => run(photo.id, () => setPrimaryPhoto(photo.id))}>
                        <Star className="h-3.5 w-3.5" /> {t('makeMain')}
                      </Button>
                    )}
                    <Button size="sm" variant="destructive" className="ml-auto h-8 px-2" disabled={busy !== null} aria-label={t('delete')}
                      onClick={() => { if (confirm(t('deleteConfirm'))) run(photo.id, () => deletePhoto(photo.id)); }}>
                      {busy === photo.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                </div>
              ))}

              {photos.length < MAX_PHOTOS && (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  disabled={busy !== null}
                  className="flex aspect-square flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 text-sm text-gray-500 transition-colors hover:border-green-500 hover:text-green-700 disabled:opacity-60"
                >
                  {busy === 'upload' ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImagePlus className="h-6 w-6" />}
                  {busy === 'upload' ? t('uploading') : t('add')}
                </button>
              )}
            </div>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) upload(file);
              }}
            />
            <p className="text-xs text-gray-500">{t('reviewNote')} {t('rules')}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
