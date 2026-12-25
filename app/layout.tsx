import type { Metadata, Viewport } from 'next';
import { Alexandria, Rakkas } from 'next/font/google';
import { getLang } from '@/lib/session';
import { LangProvider } from './ui/lang';
import { Offline } from './ui/offline';
import './globals.css';

const text = Alexandria({ subsets: ['arabic', 'latin'], variable: '--font-text' });
const sign = Rakkas({ subsets: ['arabic', 'latin'], weight: '400', variable: '--font-sign' });

export const metadata: Metadata = {
  title: { default: 'كشف | Kashf', template: '%s | كشف' },
  description: 'احجز ميعادك عند الدكتور وتابع دورك من موبايلك. Book the doctor and follow your turn from your phone.',
  applicationName: 'Kashf',
  appleWebApp: { capable: true, title: 'كشف', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
  openGraph: { type: 'website', title: 'Kashf: a doctor’s clinic as a phone app', siteName: 'Kashf' },
  twitter: { card: 'summary_large_image' },
};
export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover',
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#e9eef2' }, { media: '(prefers-color-scheme: dark)', color: '#0f1624' }],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`${text.variable} ${sign.variable}`}>
      <body><LangProvider lang={lang}>{children}</LangProvider><Offline /></body>
    </html>
  );
}
