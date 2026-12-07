export const dynamic = 'force-dynamic';
import Link from 'next/link';
import {
  Wallet, UserPlus, Link2, Activity, ClipboardCheck, Flag, CreditCard, ArrowUpRight, ArrowDownRight, Minus, ArrowRight, Percent,
} from 'lucide-react';
import { Gender, Prisma, ProfileStatus, ReportStatus, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { adminBiodataHref } from '@/lib/biodata-url';
import { IMPORTED_EMAIL_DOMAIN } from '@/lib/imported-biodata';
import { GENDER_LABELS, STATUS_LABELS, bnDate, bnNumber } from '@/lib/admin-labels';
import { MANUAL_METHOD_LABELS, type ManualMethod } from '@/lib/manual-payment';
import { Button } from '@/components/ui/button';
import { DailyBarChart, DailyLineChart, SplitBar, type Point } from '@/components/admin/charts';
import { CHART_THEME } from '@/lib/chart-theme';
import { cn } from '@/lib/utils';

const DAY = 24 * 60 * 60 * 1000;
const DHAKA_OFFSET = 6 * 60 * 60 * 1000; // Bangladesh is UTC+6 all year

/** Midnight in Dhaka, `daysAgo` days back, as a UTC Date */
function dhakaMidnight(daysAgo: number) {
  const d = new Date(Date.now() + DHAKA_OFFSET);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - DHAKA_OFFSET - daysAgo * DAY);
}

const hoursAgo = (h: number) => new Date(Date.now() - h * 60 * 60 * 1000);

/** The last 30 Dhaka days (oldest first), each with its value or 0 */
function fillDays(rows: { d: string; v: number }[], start: Date, days: number): Point[] {
  const byDay = new Map(rows.map(r => [r.d, Number(r.v)]));
  return Array.from({ length: days }, (_, i) => {
    const key = new Date(start.getTime() + DHAKA_OFFSET + i * DAY).toISOString().slice(0, 10);
    return { date: key, value: byDay.get(key) ?? 0 };
  });
}

/** Card surface shared by every block on the page: soft ring instead of a hard border */
const CARD = 'rounded-2xl bg-white ring-1 ring-gray-200 shadow-[0_1px_2px_rgba(16,24,40,0.04)]';

const dhakaHour = () => Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Dhaka', hour: 'numeric', hour12: false })) % 24;
function greeting() {
  const h = dhakaHour();
  return h < 5 ? 'শুভ রাত্রি 🌙' : h < 12 ? 'শুভ সকাল ☀️' : h < 17 ? 'শুভ দুপুর 🌤️' : h < 20 ? 'শুভ সন্ধ্যা 🌆' : 'শুভ রাত্রি 🌙';
}
const nowLabel = () =>
  new Date().toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

const money = (n: number) => `৳${Math.round(n).toLocaleString('bn-BD')}`;

/** Change vs the previous period, as a whole percentage (null when there's nothing to compare against) */
const change = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

export default async function AdminDashboardPage() {
  const start30 = dhakaMidnight(29); // today and the 29 days before
  const start60 = dhakaMidnight(59);
  const since7 = hoursAgo(7 * 24);
  // Real members: not admins, not the placeholder accounts behind imported biodatas
  const members: Prisma.UserWhereInput = { role: Role.USER, NOT: { email: { endsWith: IMPORTED_EMAIL_DOMAIN } } };
  const completed = { status: 'COMPLETED' as const };

  const [
    revenue30, revenuePrev, revenueAll, users30, usersPrev, totalMembers, conn30, connPrev, active7, payingRows,
    pendingReview, openReports, pendingManual, byStatus, male, female, revenueDaily, signupDaily, recentPayments, queue,
  ] = await Promise.all([
    prisma.payment.aggregate({ _sum: { amount: true }, where: { ...completed, createdAt: { gte: start30 } } }),
    prisma.payment.aggregate({ _sum: { amount: true }, where: { ...completed, createdAt: { gte: start60, lt: start30 } } }),
    prisma.payment.aggregate({ _sum: { amount: true }, where: completed }),
    prisma.user.count({ where: { ...members, createdAt: { gte: start30 } } }),
    prisma.user.count({ where: { ...members, createdAt: { gte: start60, lt: start30 } } }),
    prisma.user.count({ where: members }),
    prisma.connection.count({ where: { createdAt: { gte: start30 } } }),
    prisma.connection.count({ where: { createdAt: { gte: start60, lt: start30 } } }),
    prisma.user.count({ where: { ...members, lastActiveAt: { gte: since7 } } }),
    prisma.payment.groupBy({ by: ['userId'], where: completed }),
    prisma.profile.count({ where: { status: ProfileStatus.PENDING_APPROVAL } }),
    prisma.report.count({ where: { status: ReportStatus.OPEN } }),
    prisma.payment.count({ where: { status: 'PENDING', provider: { startsWith: 'manual_' } } }),
    prisma.profile.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.profile.count({ where: { status: ProfileStatus.APPROVED, gender: Gender.MALE } }),
    prisma.profile.count({ where: { status: ProfileStatus.APPROVED, gender: Gender.FEMALE } }),
    // Stored times are UTC; +6h gives the Dhaka calendar day
    prisma.$queryRaw<{ d: string; v: number }[]>`
      SELECT to_char("createdAt" + interval '6 hours', 'YYYY-MM-DD') AS d, COALESCE(SUM(amount), 0)::float AS v
      FROM payments WHERE status = 'COMPLETED' AND "createdAt" >= ${start30} GROUP BY 1`,
    prisma.$queryRaw<{ d: string; v: number }[]>`
      SELECT to_char("createdAt" + interval '6 hours', 'YYYY-MM-DD') AS d, COUNT(*)::int AS v
      FROM users WHERE role = 'USER' AND email NOT LIKE ${'%' + IMPORTED_EMAIL_DOMAIN} AND "createdAt" >= ${start30} GROUP BY 1`,
    prisma.payment.findMany({
      orderBy: { createdAt: 'desc' },
      take: 7,
      select: {
        id: true, amount: true, status: true, provider: true, createdAt: true,
        user: { select: { email: true, name: true } },
        package: { select: { name: true } },
      },
    }),
    prisma.profile.findMany({
      where: { status: ProfileStatus.PENDING_APPROVAL },
      orderBy: { updatedAt: 'asc' },
      take: 6,
      select: { id: true, oderId: true, displayName: true, gender: true, district: true, updatedAt: true, user: { select: { email: true } } },
    }),
  ]);

  const rev30 = Number(revenue30._sum.amount ?? 0);
  const revPrev = Number(revenuePrev._sum.amount ?? 0);
  const paying = payingRows.length;
  const conversion = totalMembers ? (paying / totalMembers) * 100 : 0;
  const statusCount = Object.fromEntries(byStatus.map(s => [s.status, s._count._all])) as Partial<Record<ProfileStatus, number>>;
  const totalBiodatas = byStatus.reduce((sum, s) => sum + s._count._all, 0);

  const kpis = [
    { label: 'আয় (৩০ দিন)', value: money(rev30), delta: change(rev30, revPrev), hint: `সর্বমোট ${money(Number(revenueAll._sum.amount ?? 0))}`, icon: Wallet, href: '/admin/payments', accent: 'bg-green-100 text-green-700' },
    { label: 'নতুন সদস্য (৩০ দিন)', value: bnNumber(users30), delta: change(users30, usersPrev), hint: `মোট ${bnNumber(totalMembers)} জন সদস্য`, icon: UserPlus, href: '/admin/users', accent: 'bg-blue-100 text-blue-700' },
    { label: 'সংযোগ কেনা (৩০ দিন)', value: bnNumber(conn30), delta: change(conn30, connPrev), hint: 'ক্রেডিট দিয়ে যোগাযোগ দেখা', icon: Link2, href: null, accent: 'bg-pink-100 text-pink-700' },
    { label: 'সক্রিয় সদস্য (৭ দিন)', value: bnNumber(active7), delta: null, hint: `মোট সদস্যের ${bnNumber(totalMembers ? Math.round((active7 / totalMembers) * 100) : 0)}%`, icon: Activity, href: '/admin/users', accent: 'bg-yellow-100 text-yellow-700' },
    { label: 'পেইড কনভার্শন', value: `${conversion.toLocaleString('bn-BD', { maximumFractionDigits: 1 })}%`, delta: null, hint: `${bnNumber(paying)} জন অন্তত একবার কিনেছেন`, icon: Percent, href: '/admin/payments', accent: 'bg-green-100 text-green-700' },
  ];

  const attention = [
    { label: 'রিভিউয়ের অপেক্ষায়', count: pendingReview, icon: ClipboardCheck, href: '/admin/biodatas?status=PENDING_APPROVAL', tone: 'yellow' as const },
    { label: 'খোলা রিপোর্ট', count: openReports, icon: Flag, href: '/admin/reports', tone: 'red' as const },
    { label: 'যাচাইয়ের অপেক্ষায় পেমেন্ট', count: pendingManual, icon: CreditCard, href: '/admin/payments', tone: 'blue' as const },
  ];

  const statusOrder: ProfileStatus[] = ['APPROVED', 'PENDING_APPROVAL', 'DRAFT', 'REJECTED', 'SUSPENDED'];
  const maxStatus = Math.max(1, ...statusOrder.map(s => statusCount[s] ?? 0));

  return (
    <div className={cn('space-y-6', CHART_THEME)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-green-700">{greeting()}</p>
          <h2 className="mt-0.5 text-[26px] font-semibold leading-tight tracking-tight text-gray-900">আজকের ওভারভিউ</h2>
          <p className="mt-1 text-sm text-gray-500">গত ৩০ দিনের হিসাব, আগের ৩০ দিনের সাথে তুলনা</p>
        </div>
        <p className="rounded-full bg-white px-3 py-1.5 text-xs text-gray-500 ring-1 ring-gray-200">
          {nowLabel()}
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
        {kpis.map(({ label, value, delta, hint, icon: Icon, href, accent }) => {
          const body = (
            <>
              <div className="flex items-start justify-between gap-2">
                <p className="text-[13px] font-medium text-gray-500">{label}</p>
                <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', accent)}><Icon className="h-4 w-4" /></span>
              </div>
              <p className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-gray-900 sm:text-[26px]">{value}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                {delta !== null && <Delta value={delta} />}
                <span className="text-gray-500">{hint}</span>
              </div>
            </>
          );
          // Five cards in two columns on phones: the last one takes the full row
          const cls = cn(CARD, 'p-4 sm:p-5', label === kpis[kpis.length - 1].label && 'col-span-2 xl:col-span-1');
          return href ? (
            <Link key={label} href={href} className={cn(cls, 'transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-md')}>{body}</Link>
          ) : (
            <div key={label} className={cls}>{body}</div>
          );
        })}
      </div>

      {/* Needs attention */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {attention.map(({ label, count, icon: Icon, href, tone }) => (
          <Link
            key={label}
            href={href}
            className={cn(
              CARD, 'flex items-center gap-4 p-4 transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-md',
              count > 0 && { yellow: 'ring-yellow-300', red: 'ring-red-300', blue: 'ring-blue-300' }[tone]
            )}
          >
            <span className={cn('flex h-11 w-11 items-center justify-center rounded-xl', count > 0
              ? { yellow: 'bg-yellow-100 text-yellow-700', red: 'bg-red-100 text-red-600', blue: 'bg-blue-100 text-blue-700' }[tone]
              : 'bg-gray-100 text-gray-500')}>
              <Icon className="h-5 w-5" />
            </span>
            <div className="flex-1">
              <p className="text-sm text-gray-600">{label}</p>
              <p className="text-xl font-semibold tabular-nums text-gray-900">{bnNumber(count)}</p>
            </div>
            <ArrowRight className="h-4 w-4 text-gray-400" />
          </Link>
        ))}
      </div>

      {/* Trends */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel title="দৈনিক আয়" subtitle={`গত ৩০ দিন · মোট ${money(rev30)}`}>
          <DailyBarChart data={fillDays(revenueDaily, start30, 30)} kind="currency" label="আয়" />
        </Panel>
        <Panel title="দৈনিক নতুন সদস্য" subtitle={`গত ৩০ দিন · মোট ${bnNumber(users30)} জন`}>
          <DailyLineChart data={fillDays(signupDaily, start30, 30)} kind="count" label="নতুন সদস্য" />
        </Panel>
      </div>

      {/* Biodatas */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel title="বায়োডাটার অবস্থা" subtitle={`মোট ${bnNumber(totalBiodatas)}টি`} className="xl:col-span-2">
          <ul className="space-y-3">
            {statusOrder.map(s => {
              const n = statusCount[s] ?? 0;
              return (
                <li key={s}>
                  <Link href={`/admin/biodatas?status=${s}`} className="group grid grid-cols-[130px_minmax(0,1fr)_56px] items-center gap-3 text-sm">
                    <span className="text-gray-600 group-hover:text-green-700">{STATUS_LABELS[s]}</span>
                    <span className="h-2.5 rounded-full bg-gray-100">
                      <span className="block h-full rounded-full" style={{ width: `${(n / maxStatus) * 100}%`, background: 'var(--chart-primary)' }} />
                    </span>
                    <span className="text-right font-semibold text-gray-900">{bnNumber(n)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="অনুমোদিত বায়োডাটা" subtitle={`পাত্র ও পাত্রী · মোট ${bnNumber(male + female)}টি`}>
          <div className="pt-4">
            <SplitBar parts={[{ label: GENDER_LABELS.MALE, value: male }, { label: GENDER_LABELS.FEMALE, value: female }]} />
          </div>
        </Panel>
      </div>

      {/* Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel
          title="সাম্প্রতিক পেমেন্ট"
          action={<Button variant="outline" size="sm" asChild><Link href="/admin/payments">সব দেখুন</Link></Button>}
          flush
        >
          {recentPayments.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-gray-500">এখনো কোনো পেমেন্ট নেই</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                  <th className="px-5 py-2 font-medium">সদস্য</th>
                  <th className="px-3 py-2 font-medium">মাধ্যম</th>
                  <th className="px-3 py-2 font-medium">অবস্থা</th>
                  <th className="px-5 py-2 text-right font-medium">পরিমাণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {recentPayments.map(p => (
                  <tr key={p.id}>
                    <td className="max-w-[180px] px-5 py-2.5">
                      <p className="truncate font-medium text-gray-900">{p.user.name ?? p.user.email}</p>
                      <p className="truncate text-xs text-gray-500">{p.package.name} · {bnDate(p.createdAt)}</p>
                    </td>
                    <td className="px-3 py-2.5 text-gray-600">
                      {p.provider.startsWith('manual_') ? MANUAL_METHOD_LABELS[p.provider.slice(7) as ManualMethod] ?? p.provider : 'CodePay'}
                    </td>
                    <td className="px-3 py-2.5"><PaymentStatus status={p.status} /></td>
                    <td className="px-5 py-2.5 text-right font-semibold text-gray-900">{money(Number(p.amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel
          title="রিভিউয়ের অপেক্ষায় (পুরাতন আগে)"
          action={<Button variant="outline" size="sm" asChild><Link href="/admin/biodatas?status=PENDING_APPROVAL">সব দেখুন</Link></Button>}
          flush
        >
          {queue.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-gray-500">রিভিউয়ের অপেক্ষায় কোনো বায়োডাটা নেই 🎉</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {queue.map(p => (
                <li key={p.id} className="flex items-center gap-4 px-5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-gray-900">{p.displayName ?? 'নাম নেই'}</p>
                    <p className="truncate text-xs text-gray-500">
                      {p.gender ? GENDER_LABELS[p.gender] : '—'} · {p.district ?? '—'} · জমা: {bnDate(p.updatedAt)}
                    </p>
                  </div>
                  <Button size="sm" asChild>
                    <Link href={adminBiodataHref(p)}>রিভিউ <ArrowRight className="h-4 w-4" /></Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Panel({ title, subtitle, action, children, className, flush }: {
  title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean;
}) {
  return (
    <section className={cn(CARD, className)}>
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
        <div>
          <h3 className="text-[15px] font-semibold text-gray-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-gray-500">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className={flush ? 'pb-2' : 'px-5 pb-5'}>{children}</div>
    </section>
  );
}

/** Up / down / flat vs the previous period; an arrow and a sign, so it never relies on color alone */
function Delta({ value }: { value: number }) {
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return (
    <span className={cn(
      'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold',
      value > 0 ? 'bg-green-100 text-green-800' : value < 0 ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'
    )}>
      <Icon className="h-3 w-3" />
      {value > 0 ? '+' : ''}{value.toLocaleString('bn-BD')}%
    </span>
  );
}

function PaymentStatus({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    COMPLETED: ['সম্পন্ন', 'bg-green-100 text-green-800'],
    PENDING: ['অপেক্ষমাণ', 'bg-yellow-100 text-yellow-800'],
    FAILED: ['ব্যর্থ', 'bg-red-100 text-red-700'],
    REFUNDED: ['ফেরত', 'bg-gray-100 text-gray-700'],
  };
  const [label, cls] = map[status] ?? [status, 'bg-gray-100 text-gray-700'];
  return <span className={cn('rounded-md px-2 py-0.5 text-xs font-semibold', cls)}>{label}</span>;
}
