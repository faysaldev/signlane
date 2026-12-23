import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ServiceWorker } from '@/components/app/install';
import { AppShell } from '@/components/app/shell';
import { SendWaiting } from '@/components/sign/waiting';
import { UploadProvider } from '@/components/app/upload';
import { THEME_SCRIPT } from '@/lib/theme';
export const metadata: Metadata = { robots: { index: false } };
export default function AppLayout({ children }: { children: ReactNode }) { return <><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /><UploadProvider><AppShell>{children}</AppShell><ServiceWorker /><SendWaiting /></UploadProvider></>; }
