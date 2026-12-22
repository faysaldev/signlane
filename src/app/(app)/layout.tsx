import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ServiceWorker } from '@/components/app/install';
import { AppShell } from '@/components/app/shell';
import { UploadProvider } from '@/components/app/upload';
export const metadata: Metadata = { robots: { index: false } };
export default function AppLayout({ children }: { children: ReactNode }) { return <UploadProvider><AppShell>{children}</AppShell><ServiceWorker /></UploadProvider>; }
