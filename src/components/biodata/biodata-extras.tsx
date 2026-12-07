'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { BadgeCheck, Camera, Check, ChevronLeft, ChevronRight, Coins, Expand, Loader2, Lock, LogIn, Send, Sparkles, X, Minus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { photoSrc } from '@/lib/photo-url';
import { requestPhotoAccess } from '@/actions/photo';

export type PhotoAccess = 'ALLOWED' | 'LOGIN' | 'NEEDS_PURCHASE' | 'NEEDS_REQUEST' | 'REQUEST_PENDING' | 'REQUEST_REJECTED';

/** "Admin verified": the team has called the member and found the biodata genuine */
export function VerifiedBadge({ className }: { className?: string }) {
  const t = useTranslations('verification');
  return (
    <span
      title={t('hint')}
      className={cn('inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-green-600 to-emerald-600 px-3 py-1 text-[12px] font-semibold text-white shadow-sm shadow-green-600/25', className)}
    >
      <BadgeCheck className="h-4 w-4" /> {t('badge')}
    </span>
  );
}

/**
 * The biodata's photos. The <img> src always points at /api/photo, which sends viewers without access a blurred
 * copy, so this component only adds the lock and the way forward; it can't leak anything by itself.
 */
export function PhotoGallery({ profileId, photos, access, loginHref, creditsHref, onRequested }: {
  profileId: string;
  photos: { url: string; isPrimary: boolean }[];
  access: PhotoAccess;
  loginHref: string;
  creditsHref: string;
  onRequested: () => void;
}) {
  const t = useTranslations('photos');
  const tc = useTranslations('common');
  const [requesting, setRequesting] = useState(false);
  const format = useFormatter();
  const [index, setIndex] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const locked = access !== 'ALLOWED';

  const request = async () => {
    setRequesting(true);
    const result = await requestPhotoAccess(profileId);
    if (result.success) {
      toast({ variant: 'success', title: t('requestSent') });
      onRequested();
    } else {
      toast({ variant: 'destructive', title: tc('error'), description: result.error });
    }
    setRequesting(false);
  };

  const cta = {
    LOGIN: { text: t('lockedLogin'), action: <Link href={loginHref}><Button className="rounded-xl"><LogIn className="h-4 w-4 mr-2" />{t('login')}</Button></Link> },
    NEEDS_PURCHASE: { text: t('lockedPurchase'), action: <Link href={creditsHref}><Button className="rounded-xl"><Coins className="h-4 w-4 mr-2" />{t('buyToSee')}</Button></Link> },
    NEEDS_REQUEST: {
      text: t('lockedPrivate'),
      action: (
        <Button className="rounded-xl" onClick={request} disabled={requesting}>
          {requesting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}{t('request')}
        </Button>
      ),
    },
    REQUEST_PENDING: { text: t('lockedPending'), action: <Button variant="secondary" disabled className="rounded-xl">{t('requestPending')}</Button> },
    REQUEST_REJECTED: { text: t('lockedRejected'), action: null },
    ALLOWED: null,
  }[access];

  const count = photos.length;
  const go = (step: number) => setIndex(i => (i + step + count) % count);

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm shadow-gray-900/5 sm:p-7">
      <h2 className="mb-5 flex items-center gap-3 text-xl font-bold text-green-800">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-green-50 text-green-700"><Camera className="h-5 w-5" /></span>
        {t('sectionTitle')}
        {count > 1 && <span className="text-sm font-medium text-gray-400">({format.number(count)})</span>}
      </h2>

      <div className="relative">
        {/* Carousel: the current photo large, the others as thumbnails below */}
        <div className="relative mx-auto max-w-md overflow-hidden rounded-2xl bg-gray-100">
          <button
            type="button"
            disabled={locked}
            onClick={() => setLightbox(true)}
            className="block w-full disabled:cursor-default"
            aria-label={t('openViewer')}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={photos[index]?.url}
              src={photoSrc(photos[index]?.url ?? '', locked ? 'thumb' : undefined)}
              alt=""
              draggable={false}
              onContextMenu={e => e.preventDefault()}
              className="aspect-[4/5] w-full select-none object-cover animate-in fade-in duration-300"
            />
          </button>
          {!locked && count > 1 && (
            <>
              <CarouselArrow side="left" onClick={() => go(-1)} label={t('previous')} />
              <CarouselArrow side="right" onClick={() => go(1)} label={t('next')} />
              <span className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/35 px-2 py-1.5 backdrop-blur-sm">
                {photos.map((p, i) => (
                  <span key={p.url} className={cn('h-1.5 rounded-full bg-white transition-all', i === index ? 'w-4' : 'w-1.5 opacity-60')} />
                ))}
              </span>
            </>
          )}
          {!locked && (
            <span className="pointer-events-none absolute right-3 top-3 flex items-center gap-1 rounded-full bg-black/40 px-2.5 py-1 text-[12px] text-white backdrop-blur-sm">
              <Expand className="h-3.5 w-3.5" /> {t('tapToEnlarge')}
            </span>
          )}
        </div>

        {count > 1 && (
          <div className="mx-auto mt-3 flex max-w-md justify-center gap-2.5">
            {photos.map((p, i) => (
              <button
                key={p.url}
                type="button"
                disabled={locked}
                onClick={() => setIndex(i)}
                aria-label={t('photoN', { n: i + 1 })}
                className={cn(
                  'h-16 w-16 overflow-hidden rounded-xl ring-2 ring-offset-2 transition disabled:cursor-default',
                  i === index ? 'ring-green-600' : 'ring-transparent opacity-70 hover:opacity-100'
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoSrc(p.url, 'thumb')} alt="" draggable={false} onContextMenu={e => e.preventDefault()} className="h-full w-full select-none object-cover" />
              </button>
            ))}
          </div>
        )}

        {cta && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl bg-white/60 p-4 text-center backdrop-blur-[2px]">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-green-700 text-white shadow"><Lock className="h-5 w-5" /></span>
            <p className="max-w-sm text-[14px] font-medium leading-relaxed text-gray-800">{cta.text}</p>
            {cta.action}
          </div>
        )}
      </div>

      {lightbox && !locked && (
        <Lightbox photos={photos} index={index} onIndex={setIndex} onClose={() => setLightbox(false)} />
      )}
    </section>
  );
}

function CarouselArrow({ side, onClick, label }: { side: 'left' | 'right'; onClick: () => void; label: string }) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        'absolute top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-gray-800 shadow-md transition hover:bg-white',
        side === 'left' ? 'left-3' : 'right-3'
      )}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}

/** Full-screen viewer: arrows, ← / → / Esc keys, swipe on phones, thumbnails along the bottom */
function Lightbox({ photos, index, onIndex, onClose }: {
  photos: { url: string }[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const t = useTranslations('photos');
  const format = useFormatter();
  const count = photos.length;
  const [touchX, setTouchX] = useState<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onIndex((index - 1 + count) % count);
      if (e.key === 'ArrowRight') onIndex((index + 1) % count);
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [index, count, onIndex, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('sectionTitle')}
      className="fixed inset-0 z-[100] flex flex-col bg-black/95 animate-in fade-in duration-200"
      onTouchStart={e => setTouchX(e.touches[0].clientX)}
      onTouchEnd={e => {
        if (touchX === null) return;
        const dx = e.changedTouches[0].clientX - touchX;
        if (Math.abs(dx) > 50) onIndex((index + (dx < 0 ? 1 : -1) + count) % count);
        setTouchX(null);
      }}
    >
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <span className="text-sm text-white/70">{format.number(index + 1)} / {format.number(count)}</span>
        <button type="button" onClick={onClose} aria-label={t('close')} className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white">
          <X className="h-6 w-6" />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4" onClick={e => e.target === e.currentTarget && onClose()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={photos[index].url}
          src={photoSrc(photos[index].url)}
          alt=""
          draggable={false}
          onContextMenu={e => e.preventDefault()}
          className="max-h-full max-w-full select-none rounded-lg object-contain animate-in fade-in zoom-in-95 duration-200"
        />
        {count > 1 && (
          <>
            <button type="button" onClick={() => onIndex((index - 1 + count) % count)} aria-label={t('previous')}
              className="absolute left-3 hidden h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:flex">
              <ChevronLeft className="h-7 w-7" />
            </button>
            <button type="button" onClick={() => onIndex((index + 1) % count)} aria-label={t('next')}
              className="absolute right-3 hidden h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:flex">
              <ChevronRight className="h-7 w-7" />
            </button>
          </>
        )}
      </div>

      {count > 1 && (
        <div className="flex justify-center gap-2.5 px-4 py-4">
          {photos.map((p, i) => (
            <button
              key={p.url}
              type="button"
              onClick={() => onIndex(i)}
              aria-label={t('photoN', { n: i + 1 })}
              className={cn('h-14 w-14 overflow-hidden rounded-lg ring-2 transition', i === index ? 'ring-white' : 'ring-transparent opacity-50 hover:opacity-90')}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoSrc(p.url, 'thumb')} alt="" draggable={false} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const FIT = {
  1: { icon: Check, chip: 'bg-green-600 text-white', card: 'border-green-200 bg-green-50/70', text: 'text-green-800', label: 'fitYes' },
  0.5: { icon: Minus, chip: 'bg-amber-500 text-white', card: 'border-amber-200 bg-amber-50/70', text: 'text-amber-800', label: 'fitPartial' },
  0: { icon: X, chip: 'bg-gray-300 text-white', card: 'border-gray-200 bg-gray-50', text: 'text-gray-500', label: 'fitNo' },
} as const;

/**
 * "How well this biodata meets what you expect in a partner", at the top of the biodata page: the score, and for
 * each expectation the viewer set, what they asked for next to what this biodata says. Also, the other way round,
 * how well the viewer meets this biodata's expectations. Visitors without a score are told how to get one.
 */
export function MatchSection({ score, rows, theirScore, hint, loginHref }: {
  score: number | null;
  rows: { key: string; fit: number; want: string | null; have: string | null }[] | null;
  theirScore: number | null;
  hint: 'LOGIN' | 'NO_BIODATA' | 'NO_EXPECTATIONS' | null;
  loginHref: string;
}) {
  const t = useTranslations('match');
  const format = useFormatter();
  const pct = (n: number) => format.number(n / 100, { style: 'percent' });

  if (score === null) {
    if (!hint) return null;
    const href = hint === 'LOGIN' ? loginHref : hint === 'NO_BIODATA' ? '/profile' : '/profile?step=about';
    return (
      <section className="flex flex-col items-center gap-4 rounded-2xl border border-green-200 bg-gradient-to-r from-green-50 to-emerald-50 p-5 text-center shadow-sm shadow-gray-900/5 sm:flex-row sm:text-left">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-green-700 shadow-sm"><Sparkles className="h-6 w-6" /></span>
        <div className="flex-1">
          <p className="font-semibold text-gray-900">{t('promptTitle')}</p>
          <p className="mt-0.5 text-[13px] text-gray-600">{t(`prompt.${hint}`)}</p>
        </div>
        <Link href={href}><Button className="rounded-xl">{t(`cta.${hint}`)}</Button></Link>
      </section>
    );
  }

  const tier = score >= 75 ? 'high' : score >= 50 ? 'mid' : 'low';
  const tone = { high: 'text-green-700', mid: 'text-amber-600', low: 'text-gray-600' }[tier];
  const ring = { high: 'stroke-green-600', mid: 'stroke-amber-500', low: 'stroke-gray-400' }[tier];
  const r = 30;
  const c = 2 * Math.PI * r;
  const matched = rows?.filter(b => b.fit === 1).length ?? 0;

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm shadow-gray-900/5 sm:p-7">
      <div className="flex flex-wrap items-center gap-5">
        <div className="relative h-20 w-20 shrink-0">
          <svg viewBox="0 0 72 72" className="h-20 w-20 -rotate-90" aria-hidden>
            <circle cx="36" cy="36" r={r} className="fill-none stroke-gray-100" strokeWidth="7" />
            <circle cx="36" cy="36" r={r} className={cn('fill-none', ring)} strokeWidth="7" strokeLinecap="round"
              strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />
          </svg>
          <span className={cn('absolute inset-0 flex items-center justify-center text-lg font-bold', tone)}>{pct(score)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-xl font-bold text-green-800"><Sparkles className="h-5 w-5" />{t('title')}</h2>
          <p className={cn('mt-1 font-semibold', tone)}>{t(`tier.${tier}`)}</p>
          {rows && <p className="text-[13px] text-gray-500">{t('matchedOf', { matched, total: rows.length })}</p>}
        </div>
        {theirScore !== null && (
          <div className="rounded-xl bg-gray-50 px-4 py-2.5 text-center ring-1 ring-gray-100">
            <p className="text-lg font-bold text-gray-800">{pct(theirScore)}</p>
            <p className="text-[12px] text-gray-500">{t('theirs')}</p>
          </div>
        )}
      </div>

      {rows && (
        <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {rows.map(({ key, fit, want, have }) => {
            const f = FIT[(fit === 1 || fit === 0.5 ? fit : 0) as 1 | 0.5 | 0];
            const Icon = f.icon;
            return (
              <li key={key} className={cn('flex items-start gap-3 rounded-xl border px-3.5 py-3', f.card)}>
                <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full', f.chip)}><Icon className="h-3.5 w-3.5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-gray-900">{t(`criteria.${key}`)}</span>
                    <span className={cn('shrink-0 text-[11px] font-medium', f.text)}>{t(f.label)}</span>
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-gray-600">
                    {t('youWant')}: <span className="font-medium text-gray-800">{want}</span>
                  </p>
                  <p className="text-[12px] leading-relaxed text-gray-600">
                    {t('theyAre')}: <span className="font-medium text-gray-800">{have}</span>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
