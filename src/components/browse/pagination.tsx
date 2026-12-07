'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Page numbers to show: always the first and last, the current page with one neighbour each side, gaps as null */
function pageList(page: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach(p => pages.add(p));
  if (page >= total - 2) [total - 3, total - 2, total - 1].forEach(p => pages.add(p));
  const sorted = [...pages].filter(p => p >= 1 && p <= total).sort((a, b) => a - b);
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1] > 1 ? [null, p] : [p]));
}

/** Numbered pagination with previous / next, and "showing 13–24 of 120" */
export function Pagination({ page, totalPages, total, pageSize, onChange }: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
}) {
  const t = useTranslations('browse');
  const format = useFormatter();
  if (totalPages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  const step = (disabled: boolean, target: number, label: string, children: React.ReactNode) => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(target)}
      aria-label={label}
      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 text-[14px] font-medium text-gray-700 shadow-sm transition-colors hover:border-green-300 hover:text-green-800 disabled:pointer-events-none disabled:opacity-40 sm:px-3.5"
    >
      {children}
    </button>
  );

  return (
    <nav aria-label={t('pagination')} className="mt-10 flex flex-col items-center gap-3">
      <div className="flex items-center gap-1.5 sm:gap-2">
        {step(page <= 1, page - 1, t('prevPage'), <><ChevronLeft className="h-4 w-4" /><span className="hidden sm:inline">{t('prev')}</span></>)}
        <div className="flex items-center gap-1 rounded-2xl bg-gray-100/80 p-1">
          {pageList(page, totalPages).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} className="w-6 text-center text-gray-400" aria-hidden>…</span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onChange(p)}
                aria-current={p === page ? 'page' : undefined}
                aria-label={t('pageN', { page: p })}
                className={cn(
                  'h-9 min-w-9 rounded-xl px-2 text-[14px] font-semibold transition-all',
                  p === page
                    ? 'bg-gradient-to-br from-green-700 to-emerald-600 text-white shadow-md shadow-green-900/20'
                    : 'text-gray-600 hover:bg-white hover:text-green-800 hover:shadow-sm'
                )}
              >
                {format.number(p)}
              </button>
            )
          )}
        </div>
        {step(page >= totalPages, page + 1, t('nextPage'), <><span className="hidden sm:inline">{t('next')}</span><ChevronRight className="h-4 w-4" /></>)}
      </div>
      <p className="text-[13px] text-gray-500">{t('showing', { from, to, total })}</p>
    </nav>
  );
}
