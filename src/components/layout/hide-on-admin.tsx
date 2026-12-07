'use client';

import { usePathname } from 'next/navigation';

/** The public site's navbar, footer and chat stay out of the admin panel, which has its own app shell */
export function HideOnAdmin({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return pathname.startsWith('/admin') ? null : <>{children}</>;
}
