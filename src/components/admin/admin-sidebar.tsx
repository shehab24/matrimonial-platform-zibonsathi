'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { signOut } from 'next-auth/react';
import {
  LayoutDashboard, ClipboardCheck, FileText, Users, Flag, Package, LogOut, Settings, CreditCard, UserCog, FileInput,
  Menu, X, ExternalLink, ShieldCheck, Globe, Images,
} from 'lucide-react';
import { Logo } from '@/components/layout/logo';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { cn } from '@/lib/utils';

type NavLink = { href: string; label: string; icon: typeof LayoutDashboard; count?: number; match?: 'review' };

const titleFor = (pathname: string, reviewing: boolean, groups: { links: NavLink[] }[]) => {
  if (reviewing) return 'রিভিউয়ের অপেক্ষায়';
  for (const g of groups) {
    for (const l of g.links) {
      const path = l.href.split('?')[0];
      if (!l.match && (pathname === path || pathname.startsWith(`${path}/`))) return l.label;
    }
  }
  return 'অ্যাডমিন';
};

/**
 * The admin app shell: a fixed dark sidebar (a slide-over drawer on phones) and a top bar, around the page.
 * The public site's navbar and footer are hidden on /admin (see HideOnAdmin).
 */
export function AdminShell({ email, pendingCount, openReports, pendingPayments, pendingPhotos, children }: {
  email: string;
  pendingCount: number;
  openReports: number;
  pendingPayments: number;
  pendingPhotos: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const reviewing = pathname === '/admin/biodatas' && searchParams.get('status') === 'PENDING_APPROVAL';

  // Close the drawer after navigating
  useEffect(() => {
    const id = setTimeout(() => setOpen(false), 0);
    return () => clearTimeout(id);
  }, [pathname, searchParams]);

  const groups: { title: string; links: NavLink[] }[] = [
    { title: 'ওভারভিউ', links: [{ href: '/admin/dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard }] },
    {
      title: 'বায়োডাটা',
      links: [
        { href: '/admin/biodatas?status=PENDING_APPROVAL', match: 'review', label: 'রিভিউয়ের অপেক্ষায়', icon: ClipboardCheck, count: pendingCount },
        { href: '/admin/photos', label: 'ছবি রিভিউ', icon: Images, count: pendingPhotos },
        { href: '/admin/biodatas', label: 'সকল বায়োডাটা', icon: FileText },
        { href: '/admin/import', label: 'বায়োডাটা ইমপোর্ট', icon: FileInput },
      ],
    },
    {
      title: 'সদস্য',
      links: [
        { href: '/admin/users', label: 'ব্যবহারকারী', icon: Users },
        { href: '/admin/reports', label: 'রিপোর্ট', icon: Flag, count: openReports },
      ],
    },
    {
      title: 'আয়',
      links: [
        { href: '/admin/payments', label: 'পেমেন্ট', icon: CreditCard, count: pendingPayments },
        { href: '/admin/packages', label: 'ক্রেডিট প্যাকেজ', icon: Package },
      ],
    },
    {
      title: 'সিস্টেম',
      links: [
        { href: '/admin/settings', label: 'সেটিংস', icon: Settings },
        { href: '/admin/account', label: 'আমার অ্যাকাউন্ট', icon: UserCog },
      ],
    },
  ];

  const isActive = ({ href, match }: NavLink) => {
    const path = href.split('?')[0];
    if (match === 'review') return reviewing;
    // The review queue and "all biodatas" share a path; the pending filter decides which is active
    if (path === '/admin/biodatas' && reviewing) return false;
    return pathname === path || (path !== '/admin/dashboard' && pathname.startsWith(`${path}/`));
  };

  const initial = (email[0] ?? 'A').toUpperCase();

  const sidebar = (
    <div className="flex h-full flex-col border-r border-white/5 bg-gradient-to-b from-slate-900 to-slate-950 text-slate-300">
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-5">
        <Link href="/admin/dashboard" className="flex items-center gap-2.5">
          <Logo alt="জীবনসাথী" tone="onDark" className="h-7 w-auto" />
          <span className="rounded-md bg-gradient-to-r from-green-500 to-emerald-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm shadow-green-500/30">Admin</span>
        </Link>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden" aria-label="মেনু বন্ধ করুন">
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-2">
        {/* The public site, opened only when asked: a new tab, so the admin panel stays where it was */}
        <a
          href="/"
          target="_blank"
          rel="noopener"
          className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[14px] text-slate-200 transition-all hover:border-green-500/40 hover:bg-green-500/10 hover:text-white"
        >
          <Globe className="h-[18px] w-[18px] shrink-0 text-green-400" />
          <span className="flex-1">ওয়েবসাইট দেখুন</span>
          <ExternalLink className="h-3.5 w-3.5 text-slate-500 group-hover:text-green-300" />
        </a>
        {groups.map(group => (
          <div key={group.title}>
            <p className="px-3 pb-1.5 text-[11px] font-medium tracking-wide text-slate-500">{group.title}</p>
            <ul className="space-y-0.5">
              {group.links.map(link => {
                const active = isActive(link);
                const Icon = link.icon;
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] transition-all',
                        active
                          ? 'bg-white/[0.07] font-semibold text-white shadow-inner shadow-white/[0.02]'
                          : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                      )}
                    >
                      {active && <span className="absolute inset-y-2 -left-3 w-1 rounded-r-full bg-green-400" aria-hidden />}
                      <Icon className={cn('h-[18px] w-[18px] shrink-0', active ? 'text-green-400' : 'text-slate-500 group-hover:text-slate-300')} />
                      <span className="flex-1 truncate">{link.label}</span>
                      {!!link.count && (
                        <span className="min-w-[22px] rounded-full bg-rose-500/90 px-1.5 py-0.5 text-center text-[11px] font-semibold text-white">
                          {link.count.toLocaleString('bn-BD')}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

      </nav>

      <div className="shrink-0 p-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-3 ring-1 ring-white/5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-green-400 to-emerald-600 text-sm font-semibold text-white">
            {initial}
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 text-[13px] font-semibold text-white">অ্যাডমিন <ShieldCheck className="h-3.5 w-3.5 text-green-400" /></p>
            <p className="truncate text-[11px] text-slate-500">{email}</p>
          </div>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: '/' })}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-rose-400"
            aria-label="লগআউট"
            title="লগআউট"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setOpen(false)} aria-label="মেনু বন্ধ করুন" />
          <aside className="relative h-full w-72 max-w-[85vw] shadow-2xl">{sidebar}</aside>
        </div>
      )}

      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-gray-200 bg-white px-4 sm:px-6 lg:px-8">
        <button type="button" onClick={() => setOpen(true)} className="-ml-1 rounded-lg p-2 text-gray-600 hover:bg-gray-100 lg:hidden" aria-label="মেনু খুলুন">
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="hidden text-[11px] text-gray-400 sm:block">অ্যাডমিন প্যানেল</p>
          <h1 className="truncate text-[15px] font-semibold leading-tight text-gray-900">{titleFor(pathname, reviewing, groups)}</h1>
        </div>
        <a
          href="/"
          target="_blank"
          rel="noopener"
          title="ওয়েবসাইট দেখুন (নতুন ট্যাবে)"
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-[13px] font-medium text-gray-700 shadow-sm transition-colors hover:border-green-300 hover:text-green-700 sm:px-3.5"
        >
          <Globe className="h-4 w-4" />
          <span className="hidden sm:inline">ওয়েবসাইট দেখুন</span>
          <ExternalLink className="hidden h-3.5 w-3.5 text-gray-400 sm:block" />
        </a>
        <ThemeToggle />
        <span className="hidden h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-green-400 to-emerald-600 text-sm font-semibold text-white md:flex" title={email}>
          {initial}
        </span>
      </header>

      <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
