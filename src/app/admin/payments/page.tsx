import Link from 'next/link';
import { AlertTriangle, BadgeCheck, CreditCard } from 'lucide-react';
import { listPayments } from '@/actions/payment';
import { PaymentActions } from '@/components/admin/payment-actions';
import { MANUAL_METHOD_LABELS, type ManualMethod } from '@/lib/manual-payment';

export const dynamic = 'force-dynamic';

const STATUS_TABS = [
  { value: 'PENDING', label: 'পেন্ডিং' },
  { value: 'COMPLETED', label: 'সম্পন্ন' },
  { value: 'FAILED', label: 'ব্যর্থ' },
  { value: '', label: 'সকল' },
] as const;

const STATUS_STYLES: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  COMPLETED: 'bg-green-100 text-green-800',
  FAILED: 'bg-red-100 text-red-700',
  REFUNDED: 'bg-gray-100 text-gray-700',
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'পেন্ডিং',
  COMPLETED: 'সম্পন্ন',
  FAILED: 'ব্যর্থ',
  REFUNDED: 'ফেরত',
};

type CodePayMeta = { status: string; paid_amount: number | null; method: string | null; trx_id: string | null; sender_number: string | null };
type ManualMeta = { method: ManualMethod; trxId: string; senderNumber: string; paidTo: string };

const bn = (n: number | string) => Number(n).toLocaleString('bn-BD');
const bnDateTime = (d: Date) => d.toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' });

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: raw } = await searchParams;
  const status = raw === undefined ? 'PENDING' : raw;
  const payments = await listPayments(
    status === 'PENDING' || status === 'COMPLETED' || status === 'FAILED' ? status : undefined
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <CreditCard className="w-6 h-6 text-green-600" />
        <h1 className="text-2xl font-bold text-gray-900">পেমেন্ট</h1>
      </div>

      <div className="rounded-lg border border-blue-100 bg-blue-50/70 p-4 text-sm leading-relaxed text-blue-900">
        <p>
          <strong>CodePay:</strong> পেমেন্ট স্বয়ংক্রিয়ভাবে যাচাই হয়ে ক্রেডিট যোগ হয়। কোনোটি পেন্ডিং থেকে গেলে &quot;যাচাই&quot; চাপুন।
        </p>
        <p className="mt-1">
          <strong>বিকাশ / নগদ / রকেট:</strong> আপনার অ্যাপে TrxID, প্রেরকের নম্বর ও টাকার পরিমাণ মিলিয়ে &quot;নিশ্চিত&quot; বা &quot;ব্যর্থ&quot; করুন।
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map(tab => (
          <Link
            key={tab.label}
            href={tab.value ? `/admin/payments?status=${tab.value}` : '/admin/payments?status='}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              status === tab.value ? 'bg-green-700 text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {payments.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gray-300 bg-white py-12 text-center text-gray-500">কোনো পেমেন্ট নেই</p>
      ) : (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          {payments.map(p => {
            const meta = (p.metadata ?? {}) as Record<string, unknown>;
            const returned = meta.returnParams as Record<string, string> | undefined;
            const codepay = meta.codepay as CodePayMeta | undefined;
            const manual = meta.manual as ManualMeta | undefined;
            const isCodePay = p.provider === 'codepay';
            const trxId = manual?.trxId ?? codepay?.trx_id ?? null;
            const sender = manual?.senderNumber ?? codepay?.sender_number ?? null;
            // The member came back saying "paid" but CodePay hasn't confirmed it yet: worth a manual check
            const claimedPaid = p.status === 'PENDING' && returned?.status?.toLowerCase() === 'completed';
            const initial = (p.user.name || p.user.email).trim().charAt(0).toUpperCase();

            return (
              <li key={p.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                  {/* Member + package */}
                  <div className="flex min-w-0 flex-1 items-start gap-3 lg:max-w-[34%]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-50 text-sm font-bold text-green-700">
                      {initial}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900">{p.user.name ?? '—'}</p>
                      <p className="truncate text-xs text-gray-500">{p.user.email}</p>
                      <p className="mt-1 text-xs text-gray-500">
                        {bnDateTime(p.createdAt)} · <span className="text-gray-700">{p.package.name}</span> ({bn(p.package.credits)} ক্রেডিট)
                      </p>
                    </div>
                  </div>

                  {/* Payment details */}
                  <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {manual ? (
                        <span className="rounded bg-pink-100 px-1.5 py-0.5 font-semibold text-pink-700">
                          {MANUAL_METHOD_LABELS[manual.method] ?? manual.method}
                        </span>
                      ) : (
                        <span className="rounded bg-blue-100 px-1.5 py-0.5 font-semibold text-blue-700">
                          CodePay{codepay?.method ? ` · ${codepay.method}` : ''}
                        </span>
                      )}
                      {!!meta.autoVerified && (
                        <span className="inline-flex items-center gap-1 rounded bg-green-50 px-1.5 py-0.5 font-medium text-green-700">
                          <BadgeCheck className="h-3 w-3" /> স্বয়ংক্রিয় যাচাই
                        </span>
                      )}
                      {claimedPaid && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">সদস্য সফল বলে ফিরেছেন</span>
                      )}
                    </div>
                    {trxId ? (
                      <p className="text-gray-600">
                        TrxID <code className="font-bold text-gray-900">{trxId}</code>
                        {sender && <> · প্রেরক <span className="font-mono text-gray-800">{sender}</span></>}
                      </p>
                    ) : (
                      <p className="truncate text-gray-400">অর্ডার <code>{p.id}</code></p>
                    )}
                    {manual?.paidTo && <p className="text-gray-400">প্রাপক <span className="font-mono">{manual.paidTo}</span></p>}
                    {!!meta.amountMismatch && (
                      <p className="flex items-center gap-1 font-semibold text-red-600">
                        <AlertTriangle className="h-3.5 w-3.5" /> টাকার পরিমাণ মেলেনি
                        {codepay?.paid_amount != null && ` (পরিশোধিত ৳ ${bn(codepay.paid_amount)})`}, নিজে দেখে নিশ্চিত করুন
                      </p>
                    )}
                    {(!!meta.failedReturn || (isCodePay && codepay && ['CANCELLED', 'EXPIRED', 'FAILED'].includes(codepay.status))) && (
                      <p className="text-red-600">গেটওয়েতে বাতিল/মেয়াদোত্তীর্ণ{codepay ? ` (${codepay.status})` : ''}</p>
                    )}
                    {typeof meta.checkoutError === 'string' && <p className="text-red-600">ত্রুটি: {meta.checkoutError}</p>}
                  </div>

                  {/* Amount, status, actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 lg:w-auto lg:flex-nowrap lg:justify-end">
                    <div className="text-left lg:text-right">
                      <p className="text-base font-bold text-gray-900">৳ {bn(p.amount)}</p>
                      <span className={`mt-0.5 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLES[p.status]}`}>
                        {STATUS_LABELS[p.status] ?? p.status}
                      </span>
                    </div>
                    {p.status === 'PENDING' && <PaymentActions paymentId={p.id} isCodePay={isCodePay} />}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
