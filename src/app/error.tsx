'use client';
import { Crash } from '@/components/app/crash';
export default function RootError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) { return <main id="main" className="grid min-h-dvh bg-frame"><Crash error={error} retry={retry} /></main>; }
