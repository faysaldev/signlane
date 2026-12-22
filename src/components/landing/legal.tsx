import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/logo';
export function Legal({ title, children }: { title: string; children: ReactNode }) {
  return <main id="main" className="mx-auto min-h-dvh max-w-2xl space-y-6 px-4 py-16"><Link href="/" className="inline-block rounded-lg"><Logo /></Link><h1 className="text-4xl">{title}</h1><p className="rounded-2xl bg-white p-5 text-sm"><strong className="font-medium">Draft.</strong> This text needs a lawyer’s review and your company details before launch.</p><div className="space-y-4 text-menu">{children}</div></main>;
}
