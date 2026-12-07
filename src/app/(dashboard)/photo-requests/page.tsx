'use client';

import { useCallback, useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Check, ImageIcon, Loader2, X } from 'lucide-react';
import { getPhotoRequests, respondPhotoRequest } from '@/actions/photo';
import { BiodataCard } from '@/components/dashboard/biodata-card';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { DashboardEmptyState, DashboardListSkeleton, DashboardPageHeader } from '@/components/dashboard/page-parts';

type Request = Extract<Awaited<ReturnType<typeof getPhotoRequests>>, { success: true }>['requests'][number];

export default function PhotoRequestsPage() {
  const t = useTranslations('photoRequests');
  const tc = useTranslations('common');
  const format = useFormatter();
  const [requests, setRequests] = useState<Request[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const apply = useCallback((result: Awaited<ReturnType<typeof getPhotoRequests>>) => {
    setRequests(result.success ? result.requests : []);
  }, []);

  const load = useCallback(async () => apply(await getPhotoRequests()), [apply]);

  useEffect(() => { getPhotoRequests().then(apply); }, [apply]);

  const respond = async (id: string, action: 'ACCEPT' | 'REJECT') => {
    setBusy(id + action);
    const result = await respondPhotoRequest(id, action);
    if (result.success) toast({ variant: 'success', title: action === 'ACCEPT' ? t('approved') : t('declined') });
    else toast({ variant: 'destructive', title: tc('error'), description: result.error });
    await load();
    setBusy(null);
  };

  const pending = requests?.filter(r => r.status === 'PENDING').length ?? 0;

  return (
    <>
      <DashboardPageHeader
        icon={ImageIcon}
        iconClassName="bg-purple-100 text-purple-700"
        title={t('title')}
        summary={requests ? t('summary', { count: pending }) : undefined}
      />
      {!requests ? (
        <DashboardListSkeleton />
      ) : requests.length === 0 ? (
        <DashboardEmptyState icon={ImageIcon} title={t('empty')} hint={t('emptyHint')} />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {requests.filter(r => r.profile).map(r => (
            <BiodataCard
              key={r.id}
              profile={{ ...r.profile!, displayName: null, education: null, maritalStatus: null }}
              footer={
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-auto text-xs text-gray-500">{format.relativeTime(new Date(r.createdAt), new Date())}</span>
                  {r.status === 'PENDING' ? (
                    <>
                      <Button size="sm" onClick={() => respond(r.id, 'ACCEPT')} disabled={busy !== null}>
                        {busy === r.id + 'ACCEPT' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} {t('approve')}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => respond(r.id, 'REJECT')} disabled={busy !== null}>
                        <X className="h-3.5 w-3.5" /> {t('decline')}
                      </Button>
                    </>
                  ) : r.status === 'ACCEPTED' ? (
                    <>
                      <span className="rounded-md bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">{t('statusApproved')}</span>
                      <Button size="sm" variant="ghost" onClick={() => respond(r.id, 'REJECT')} disabled={busy !== null}>{t('revoke')}</Button>
                    </>
                  ) : (
                    <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">{t('statusDeclined')}</span>
                  )}
                </div>
              }
            />
          ))}
        </div>
      )}
    </>
  );
}
