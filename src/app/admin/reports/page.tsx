'use client';

import { BrandLoader } from '@/components/ui/brand-loader';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { listReports, refundFakeContactReport, resolveReport } from '@/actions/admin';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import { REPORT_REASON_LABELS } from '@/lib/admin-labels';

interface Report {
  id: string;
  reason: string;
  details: string | null;
  createdAt: string;
  connectionId: string | null;
  submitter: { email: string; name: string | null };
  target: {
    email: string;
    name: string | null;
    profile: { id: string; oderId: string | null; phoneNumber: string | null; guardianPhone: string | null } | null;
  };
}

export default function AdminReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);

  const show = (result: Awaited<ReturnType<typeof listReports>>) => {
    if (result.success) setReports((result.reports ?? []) as unknown as Report[]);
    setIsLoading(false);
  };

  // Refreshes in place after an action; isLoading only covers the first load
  const load = async () => show(await listReports());

  useEffect(() => { listReports().then(show); }, []);

  const handleResolve = async (reportId: string) => {
    const result = await resolveReport(reportId, notes[reportId] ?? '');
    if (result.success) {
      toast({ variant: 'success', title: 'রিপোর্ট সমাধান করা হয়েছে' });
      await load();
    } else {
      toast({ variant: 'destructive', title: 'ত্রুটি', description: result.error });
    }
  };

  const handleRefund = async (reportId: string) => {
    if (!confirm('নম্বরগুলো যাচাই করে ভুয়া/বন্ধ পেয়েছেন? রিপোর্টকারীকে ক্রেডিট ফেরত দেওয়া হবে।')) return;
    const result = await refundFakeContactReport(reportId, notes[reportId] ?? '');
    if (result.success) {
      toast({ variant: 'success', title: 'ক্রেডিট ফেরত দেওয়া হয়েছে' });
      await load();
    } else {
      toast({ variant: 'destructive', title: 'ত্রুটি', description: result.error });
    }
  };

  if (isLoading) return <BrandLoader />;

  return (
    <div>
      <div className="mb-6 bg-white rounded-xl border border-gray-200 shadow-sm px-6 py-5">
        <h1 className="text-2xl font-bold text-gray-900">রিপোর্ট</h1>
        <p className="text-gray-500 mt-1">মোট {reports.length} টি খোলা রিপোর্ট</p>
      </div>

      {reports.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-gray-500">কোনো খোলা রিপোর্ট নেই</CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <Card key={report.id}>
              <CardContent className="pt-6 space-y-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-semibold text-gray-900">{REPORT_REASON_LABELS[report.reason] ?? report.reason}</p>
                    <p className="text-sm text-gray-500">
                      রিপোর্টকারী: {report.submitter.name ?? report.submitter.email} → অভিযুক্ত: {report.target.name ?? report.target.email}
                    </p>
                  </div>
                  <p className="text-xs text-gray-400">{new Date(report.createdAt).toLocaleDateString('bn-BD')}</p>
                </div>
                {report.target.profile && (
                  <p className="text-sm text-gray-600">
                    বায়োডাটা:{' '}
                    <Link href={`/admin/biodatas/${encodeURIComponent(report.target.profile.oderId ?? report.target.profile.id)}`} className="font-medium text-green-700 hover:underline">
                      {report.target.profile.oderId ?? 'বিস্তারিত'}
                    </Link>
                  </p>
                )}
                {report.reason === 'FAKE_CONTACT' && report.target.profile && (
                  <div className="rounded-md bg-yellow-50 px-3 py-2 text-sm text-gray-800">
                    <p className="font-medium">কল করে যাচাই করুন:</p>
                    <p>মোবাইল: {report.target.profile.phoneNumber ?? '—'} · অভিভাবক: {report.target.profile.guardianPhone ?? '—'}</p>
                    <p className="mt-1 text-xs text-gray-600">নম্বর সত্যিই কাজ না করলে &quot;ক্রেডিট ফেরত&quot; দিন। নম্বর ঠিক থাকলে (শুধু সাড়া না দিলে বা প্রত্যাখ্যান করলে) &quot;সমাধান&quot; দিন, ক্রেডিট ফেরত হবে না।</p>
                  </div>
                )}
                {report.details && <p className="text-sm text-gray-700">{report.details}</p>}
                <div className="flex gap-2">
                  <Input
                    placeholder="অ্যাডমিন নোট"
                    value={notes[report.id] ?? ''}
                    onChange={(e) => setNotes((n) => ({ ...n, [report.id]: e.target.value }))}
                  />
                  {report.reason === 'FAKE_CONTACT' && report.connectionId && (
                    <Button variant="outline" className="shrink-0 border-green-700 text-green-700" onClick={() => handleRefund(report.id)}>ক্রেডিট ফেরত</Button>
                  )}
                  <Button className="shrink-0" onClick={() => handleResolve(report.id)}>সমাধান</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
