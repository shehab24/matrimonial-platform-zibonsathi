import type { Metadata } from 'next';
import { Inter, Noto_Sans_Bengali } from 'next/font/google';
import localFont from 'next/font/local';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import './globals.css';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { HideOnAdmin } from '@/components/layout/hide-on-admin';
import { Toaster } from '@/components/ui/toast';
import SessionProvider from '@/components/auth/session-provider';
import { themeInitScript } from '@/components/theme/theme-toggle';
import { auth } from '@/lib/auth';
import ChatWidget from '@/components/ChatWidget';
import { Suspense } from 'react';
import { NavigationProgress } from '@/components/layout/navigation-progress';


// Inter renders Latin text (emails, IDs, English UI) so Latin digits never pick up Bangla-font shapes;
// Bangla glyphs fall through to SolaimanLipi, with Noto Sans Bengali as a fallback while it loads
const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const solaimanLipi = localFont({
  src: [
    { path: './fonts/solaimanlipi-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/solaimanlipi-bold.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-solaiman-lipi',
  display: 'swap',
});
const notoBengali = Noto_Sans_Bengali({ subsets: ['bengali'], variable: '--font-noto-bengali' });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta');
  return { title: t('title'), description: t('description') };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Load the session on the server so the navbar renders the right state on first paint
  const session = await auth();
  const locale = await getLocale();

  return (
    <html lang={locale} className={`${inter.variable} ${solaimanLipi.variable} ${notoBengali.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col antialiased bg-gray-50" style={{ fontFamily: 'var(--font-inter), var(--font-solaiman-lipi), var(--font-noto-bengali), sans-serif' }}>
        <Suspense fallback={null}><NavigationProgress /></Suspense>
        <NextIntlClientProvider>
          <SessionProvider session={session}>
            <HideOnAdmin><Navbar /></HideOnAdmin>
            <main className="flex-1">{children}</main>
            <HideOnAdmin><Footer /></HideOnAdmin>
            <Toaster />
            <HideOnAdmin><ChatWidget /></HideOnAdmin>
          </SessionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
