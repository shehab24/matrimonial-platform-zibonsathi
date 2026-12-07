'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { Coins, Eye, Lock, UserRound } from 'lucide-react';
import { getMyViewers } from '@/actions/viewers';
import { BiodataCard } from '@/components/dashboard/biodata-card';
import { GenderAvatar } from '@/components/ui/gender-avatar';
import { Button } from '@/components/ui/button';
import { DashboardEmptyState, DashboardListSkeleton, DashboardPageHeader } from '@/components/dashboard/page-parts';

type Result = Awaited<ReturnType<typeof getMyViewers>>;

export default function ViewersPage() {
  const t = useTranslations('viewers');
  const format = useFormatter();
  const [data, setData] = useState<Result | null>(null);

  useEffect(() => { getMyViewers().then(setData); }, []);

  const ok = data?.success && data.hasProfile ? data : null;

  return (
    <>
      <DashboardPageHeader
        icon={Eye}
        iconClassName="bg-blue-100 text-blue-700"
        title={t('title')}
        summary={ok ? t('summary', { total: ok.total, week: ok.thisWeek }) : undefined}
      />
      {!data ? (
        <DashboardListSkeleton />
      ) : !data.success ? (
        <DashboardEmptyState icon={Eye} title={data.error} hint="" />
      ) : !data.hasProfile ? (
        <DashboardEmptyState icon={Eye} title={t('noBiodata')} hint={t('noBiodataHint')} />
      ) : data.total === 0 ? (
        <DashboardEmptyState icon={Eye} title={t('empty')} hint={t('emptyHint')} />
      ) : data.locked ? (
        // Unpaid: the page only has each viewer's gender, so there's nothing behind the blur to uncover
        <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-white p-6">
          <div className="grid grid-cols-2 gap-4 blur-sm sm:grid-cols-3" aria-hidden>
            {data.previews.map((p, i) => (
              <div key={i} className="flex flex-col items-center gap-2 rounded-xl border border-gray-100 bg-gray-50 p-4">
                <GenderAvatar gender={p.gender} className="h-16 w-16" />
                <span className="h-3 w-20 rounded bg-gray-200" />
                <span className="h-3 w-14 rounded bg-gray-200" />
              </div>
            ))}
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/50 p-6 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-green-700 text-white shadow"><Lock className="h-5 w-5" /></span>
            <p className="text-lg font-bold text-gray-900">{t('lockedTitle', { count: data.total })}</p>
            <p className="max-w-md text-sm text-gray-600">{t('lockedBody')}</p>
            <Link href="/credits?from=/viewers"><Button className="rounded-xl"><Coins className="h-4 w-4 mr-2" />{t('unlock')}</Button></Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {data.viewers.map((v, i) => {
            const when = <span className="text-xs text-gray-500">{t('viewedAt', { when: format.relativeTime(new Date(v.viewedAt), new Date()) })}</span>;
            return v.profile ? (
              <BiodataCard
                key={v.profile.id}
                profile={{ ...v.profile, displayName: null, education: null }}
                footer={when}
              />
            ) : (
              <div key={`anon-${i}`} className="flex items-center gap-4 rounded-xl border border-gray-200 bg-white p-5">
                {v.gender ? <GenderAvatar gender={v.gender} className="h-14 w-14" /> : <UserRound className="h-14 w-14 text-gray-300" />}
                <div>
                  <p className="font-medium text-gray-800">{t('unpublishedViewer')}</p>
                  {when}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
