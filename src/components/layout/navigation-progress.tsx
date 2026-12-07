'use client';

import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * A thin green bar across the top of the screen from the moment an internal link is clicked until the next page
 * is shown, so a slow page never looks like a blank or frozen screen. It is visible only while the URL is still
 * the one the click came from; when the new page arrives the URL changes and the bar disappears by itself.
 */
/** One spelling for a URL, whichever way its Bangla text or commas happen to be encoded */
const normalize = (path: string, search: string) => {
  let p = path;
  try { p = decodeURIComponent(path); } catch {}
  const q = new URLSearchParams(search).toString();
  return q ? `${p}?${q}` : p;
};

export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const current = normalize(pathname, search);
  const [from, setFrom] = useState<string | null>(null);

  useEffect(() => {
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // The address bar still shows the page the click came from
      const here = normalize(window.location.pathname, window.location.search);
      // Same page, or only a #hash change: nothing to load
      if (normalize(url.pathname, url.search) === here) return;
      setFrom(here);
      // Never leave the bar stuck if a navigation is cancelled
      clearTimeout(giveUp);
      giveUp = setTimeout(() => setFrom(null), 15000);
    };
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      clearTimeout(giveUp);
    };
  }, []);

  if (from === null || from !== current) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[200] h-[3px]" role="progressbar" aria-label="Loading">
      <div className="nav-progress relative h-full overflow-hidden rounded-r-full bg-gradient-to-r from-green-600 via-emerald-500 to-green-400 shadow-[0_0_10px_rgba(34,197,94,0.7)]">
        <span className="nav-shimmer absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/60 to-transparent" />
      </div>
    </div>
  );
}
