'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const ONLINE_WINDOW = 10 * 60 * 1000;

/**
 * "Active 3 hours ago", or "Active now" with a green dot within the last 10 minutes. Renders nothing for
 * members who haven't been seen since tracking began (and imported biodatas, which have no real account).
 */
export function LastActive({ at, className, compact }: { at: string | Date | null | undefined; className?: string; compact?: boolean }) {
  const t = useTranslations('activity');
  const format = useFormatter();
  if (!at) return null;
  const date = new Date(at);
  const now = new Date();
  const online = now.getTime() - date.getTime() < ONLINE_WINDOW;
  const exact = format.dateTime(date, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <span title={t('exact', { date: exact })} className={cn('inline-flex items-center gap-1.5', className)}>
      <span className={cn('h-2 w-2 shrink-0 rounded-full', online ? 'bg-green-500' : 'bg-gray-300')} aria-hidden />
      {online ? t('now') : t(compact ? 'agoShort' : 'ago', { when: format.relativeTime(date, now) })}
    </span>
  );
}
