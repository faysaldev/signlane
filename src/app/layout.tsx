import { APP_NAME, APP_TAGLINE } from '@/shared';
import type { Metadata, Viewport } from 'next';
import { Caveat, Dancing_Script, Great_Vibes, Plus_Jakarta_Sans, Sacramento, Source_Serif_4 } from 'next/font/google';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import { PhoneApp } from '@/components/app/install';
import { ClickRing } from '@/components/click-ring';
import { siteUrl } from '@/lib/site';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin', 'latin-ext'], variable: '--font-jakarta' });
const serif = Source_Serif_4({ subsets: ['latin', 'latin-ext'], variable: '--font-serif-text', preload: false });
const s1 = Great_Vibes({ weight: '400', subsets: ['latin', 'latin-ext'], variable: '--font-script-1', preload: false });
const s2 = Dancing_Script({ subsets: ['latin', 'latin-ext'], variable: '--font-script-2', preload: false });
const s3 = Caveat({ subsets: ['latin', 'latin-ext'], variable: '--font-script-3', preload: false });
const s4 = Sacramento({ weight: '400', subsets: ['latin', 'latin-ext'], variable: '--font-script-4', preload: false });

export const generateMetadata = async (): Promise<Metadata> => ({
  metadataBase: new URL(await siteUrl()),
  applicationName: APP_NAME,
  // No default: it would win over the titles that pages set once they know the name of a document.
  title: { default: '', template: `%s | ${APP_NAME}` },
  description: `${APP_TAGLINE} Create proposals, sign PDFs, request signatures and track every agreement with ${APP_NAME}.`,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: 'default' },
  openGraph: { siteName: APP_NAME, type: 'website' },
  twitter: { card: 'summary_large_image' },
});
export const viewport: Viewport = { themeColor: '#F2F2ED' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={[jakarta, serif, s1, s2, s3, s4].map((f) => f.variable).join(' ')}>
      <body>
        <a href="#main" className="sr-only z-50 rounded-lg bg-panel px-4 py-2 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
        {children}
        <ClickRing /><PhoneApp />
        <Toaster position="bottom-right" toastOptions={{ style: { borderRadius: 16, fontFamily: 'inherit', border: '1px solid var(--border)', background: 'var(--popover)', color: 'var(--popover-foreground)' } }} />
      </body>
    </html>
  );
}
