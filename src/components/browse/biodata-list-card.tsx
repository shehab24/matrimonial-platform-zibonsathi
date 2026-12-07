'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useFormatter, useTranslations } from 'next-intl';
import { ArrowRight, CalendarDays, Ruler, MapPin, CircleDot, Palette, Briefcase, Heart, BadgeCheck, CameraOff, Sparkles } from 'lucide-react';
import { photoSrc } from '@/lib/photo-url';
import { LastActive } from '@/components/ui/last-active';
import { toggleFavorite } from '@/actions/favorite';
import { toast } from '@/hooks/use-toast';
import { GenderAvatar } from '@/components/ui/gender-avatar';
import { cn } from '@/lib/utils';
import { biodataHref } from '@/lib/biodata-url';

export interface BrowseProfile {
  id: string;
  oderId: string | null;
  dateOfBirth: string | null;
  heightInches: number | null;
  skinTone: string | null;
  upazila: string | null;
  gender: string | null;
  division: string | null;
  district: string | null;
  education: string | null;
  occupation: string | null;
  maritalStatus: string | null;
  isFavorite: boolean;
  photos: { url: string }[];
  verified?: boolean;
  matchScore?: number | null;
  lastActiveAt?: string | Date | null;
}

function calcAge(dob: string | null): number | null {
  if (!dob) return null;
  return new Date().getFullYear() - new Date(dob).getFullYear();
}

/** Browse-grid card: photo on top, biodata no., last active and key facts below. */
export function BiodataListCard({ profile }: { profile: BrowseProfile }) {
  const t = useTranslations('browse');
  const tc = useTranslations('common');
  const tm = useTranslations('maritalStatus');
  const td = useTranslations('divisions');
  const to = useTranslations('options');
  const opt = (value: string) => (to.has(value) ? to(value) : value);
  const format = useFormatter();
  const router = useRouter();
  const { status: sessionStatus } = useSession();
  const [isFavorite, setIsFavorite] = useState(profile.isFavorite);
  const [saving, setSaving] = useState(false);
  const href = biodataHref(profile);

  const age = calcAge(profile.dateOfBirth);
  const female = profile.gender === 'FEMALE';
  const location =
    [profile.upazila, profile.district].filter(Boolean).join(', ') ||
    [profile.district, profile.division && (td.has(profile.division) ? td(profile.division) : profile.division)]
      .filter(Boolean).join(', ') || null;
  // Complexion for brides, occupation for grooms; either falls back to the other
  const skin = profile.skinTone ? opt(profile.skinTone) : null;
  const occupation = profile.occupation ? opt(profile.occupation) : null;
  const fourth = female
    ? { icon: skin || !occupation ? Palette : Briefcase, text: skin ?? occupation }
    : { icon: occupation || !skin ? Briefcase : Palette, text: occupation ?? skin };
  const marital =
    profile.maritalStatus === 'WIDOWED' ? t(female ? 'widow' : 'widower')
    : profile.maritalStatus ? tm(profile.maritalStatus) : null;
  // Always the same five lines, so every card has the same shape; missing facts say so
  const rows = [
    { icon: CalendarDays, text: age === null ? null : tc('years', { age }) },
    {
      icon: Ruler,
      text: profile.heightInches
        ? t('height', { feet: format.number(Math.floor(profile.heightInches / 12)), inches: format.number(profile.heightInches % 12) })
        : null,
    },
    { icon: MapPin, text: location },
    fourth,
    { icon: CircleDot, text: marital },
  ];

  const onFavorite = async () => {
    if (sessionStatus !== 'authenticated') {
      router.push(`/login?callbackUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    setSaving(true);
    const result = await toggleFavorite(profile.id);
    if (result.success && result.isFavorite !== undefined) {
      setIsFavorite(result.isFavorite);
    } else if (!result.success) {
      toast({ variant: 'destructive', title: tc('error'), description: result.error });
    }
    setSaving(false);
  };

  const hasPhoto = !!profile.photos?.[0];
  const [ageRow, heightRow, locationRow, fourthRow, maritalRow] = rows;
  const fact = ({ icon: Icon, text }: (typeof rows)[number], wide?: boolean) => (
    <li className={cn('flex min-w-0 items-center gap-2 text-[13.5px] text-gray-800', wide && 'col-span-2')}>
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-50 text-green-700">
        <Icon className="h-3.5 w-3.5" />
      </span>
      <span className={cn('min-w-0 truncate', !text && 'text-gray-400')}>{text ?? t('notMentioned')}</span>
    </li>
  );

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm shadow-gray-900/5 transition-all hover:-translate-y-0.5 hover:border-green-200 hover:shadow-lg hover:shadow-green-900/10">
      {/* Top: photo (or silhouette) on a soft band, with the match score and favourite over it */}
      <Link href={href} className="relative flex h-40 items-center justify-center bg-gradient-to-br from-green-50 via-emerald-50 to-white">
        <span className="relative">
          {hasPhoto ? (
            // Blurred unless this viewer may see it: /api/photo decides
            <img src={photoSrc(profile.photos[0].url, 'thumb')} alt="" draggable={false} className="h-28 w-28 select-none rounded-full object-cover shadow-md ring-4 ring-white" />
          ) : (
            <GenderAvatar gender={profile.gender} className="h-28 w-28 bg-white shadow-md ring-4 ring-white" />
          )}
          {!hasPhoto && (
            <span title={t('noPhoto')} className="absolute bottom-0.5 left-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-gray-400 shadow-sm ring-1 ring-gray-200">
              <CameraOff className="h-3.5 w-3.5" />
              <span className="sr-only">{t('noPhoto')}</span>
            </span>
          )}
          {profile.verified && (
            <span title={t('verified')} className="absolute bottom-0.5 right-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-green-700 shadow-sm">
              <BadgeCheck className="h-6 w-6" />
            </span>
          )}
        </span>
        {profile.matchScore != null && (
          <span title={t('matchTitle')} className={cn(
            'absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold shadow-sm',
            profile.matchScore >= 75 ? 'bg-green-600 text-white' : profile.matchScore >= 50 ? 'bg-amber-500 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200'
          )}>
            <Sparkles className="h-3.5 w-3.5" />{t('match', { score: format.number(profile.matchScore) })}
          </span>
        )}
      </Link>
      <button
        type="button"
        onClick={onFavorite}
        disabled={saving}
        aria-pressed={isFavorite}
        aria-label={isFavorite ? t('removeFavorite') : t('addFavorite')}
        className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-gray-500 shadow-sm transition-colors hover:text-red-500 disabled:opacity-50"
      >
        <Heart className={cn('h-[18px] w-[18px]', isFavorite && 'fill-red-500 text-red-500')} />
      </button>

      {/* Bottom: who, when they were last here, key facts, and the way in */}
      <div className="flex flex-1 flex-col px-4 pb-4 pt-3">
        <div className="text-center">
          {profile.oderId && <Link href={href} className="text-[17px] font-bold tracking-wide text-gray-900 hover:text-green-700">{profile.oderId}</Link>}
          <div className="mt-0.5 flex h-5 justify-center">
            <LastActive at={profile.lastActiveAt} compact className="text-[12px] text-gray-500" />
          </div>
        </div>

        <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-gray-100 pt-3">
          {fact(ageRow)}
          {fact(heightRow)}
          {fact(fourthRow)}
          {fact(maritalRow)}
          {fact(locationRow, true)}
        </ul>

        <Link
          href={href}
          className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-green-50 py-2.5 text-[14px] font-bold text-green-800 transition-colors group-hover:bg-green-700 group-hover:text-white"
        >
          {t('viewBiodata')}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
