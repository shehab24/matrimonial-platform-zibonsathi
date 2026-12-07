export const dynamic = 'force-dynamic';
import { redirect } from 'next/navigation';
import { ProfileStatus, ReportStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { Anek_Bangla } from 'next/font/google';
import { AdminShell } from '@/components/admin/admin-sidebar';

// A cleaner, more modern Bangla face for the admin panel only (the public site keeps its own fonts).
// Anek Bangla rather than Hind Siliguri: Hind draws ১ as a small hook that is hard to read in a numbers-heavy panel.
const adminFont = Anek_Bangla({ subsets: ['bengali', 'latin'], variable: '--font-admin', display: 'swap' });

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  if (!session?.user || session.user.role !== 'ADMIN') {
    redirect('/');
  }

  const [pendingCount, openReports, pendingPayments, pendingPhotos] = await Promise.all([
    prisma.profile.count({ where: { status: ProfileStatus.PENDING_APPROVAL } }),
    prisma.report.count({ where: { status: ReportStatus.OPEN } }),
    // Manual (bKash/Nagad) payments waiting for an admin to check the transaction
    prisma.payment.count({ where: { status: 'PENDING', provider: { startsWith: 'manual_' } } }),
    prisma.profilePhoto.count({ where: { status: 'PENDING' } }),
  ]);

  return (
    <div
      className={`${adminFont.variable} antialiased`}
      // Inter keeps Latin text (emails, IDs) crisp; Bangla falls through to Hind Siliguri
      style={{ fontFamily: 'var(--font-inter), var(--font-admin), var(--font-noto-bengali), sans-serif' }}
    >
    <AdminShell
      email={session.user.email ?? ''}
      pendingCount={pendingCount}
      openReports={openReports}
      pendingPayments={pendingPayments}
      pendingPhotos={pendingPhotos}
    >
      {children}
    </AdminShell>
    </div>
  );
}
