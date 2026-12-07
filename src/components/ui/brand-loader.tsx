import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

/**
 * The site's loading state: a green heart beating inside a spinning ring, with "Loading…" and three bouncing
 * dots. Works in server components (loading.tsx) and client pages alike.
 */
export function BrandLoader({ label, className, size = 'md' }: { label?: string; className?: string; size?: 'sm' | 'md' }) {
  const t = useTranslations('common');
  const box = size === 'sm' ? 'h-12 w-12' : 'h-16 w-16';
  return (
    <div role="status" aria-live="polite" className={cn('flex flex-col items-center justify-center gap-4 py-20', className)}>
      <div className={cn('relative', box)}>
        {/* Soft halo */}
        <span className="absolute inset-0 animate-ping rounded-full bg-green-500/15 [animation-duration:1.8s]" aria-hidden />
        {/* Track and spinning arc */}
        <svg viewBox="0 0 64 64" className="absolute inset-0 h-full w-full" aria-hidden>
          <circle cx="32" cy="32" r="28" fill="none" strokeWidth="4" className="stroke-green-100" />
        </svg>
        <svg viewBox="0 0 64 64" className="absolute inset-0 h-full w-full animate-spin [animation-duration:1.1s]" aria-hidden>
          <defs>
            <linearGradient id="brand-loader-arc" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#15803d" />
              <stop offset="1" stopColor="#34d399" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="28" fill="none" strokeWidth="4" strokeLinecap="round" stroke="url(#brand-loader-arc)" strokeDasharray="60 116" />
        </svg>
        {/* Beating heart */}
        <svg viewBox="0 0 24 24" className="loader-beat absolute inset-0 m-auto h-[42%] w-[42%] fill-green-600" aria-hidden>
          <path d="M12 21s-6.7-4.35-9.3-8.1C.9 10.2 1.6 6.6 4.5 5.3c2.2-1 4.4-.2 5.6 1.5L12 9l1.9-2.2c1.2-1.7 3.4-2.5 5.6-1.5 2.9 1.3 3.6 4.9 1.8 7.6C18.7 16.65 12 21 12 21z" />
        </svg>
      </div>
      <p className="flex items-end gap-1 text-[14px] font-medium text-gray-500">
        {label ?? t('loadingShort')}
        <span className="flex gap-0.5 pb-1" aria-hidden>
          {[0, 1, 2].map(i => (
            <span key={i} className="loader-dot h-1 w-1 rounded-full bg-green-600" style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </span>
      </p>
    </div>
  );
}
