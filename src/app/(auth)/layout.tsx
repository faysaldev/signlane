import Link from 'next/link';
import type { ReactNode } from 'react';
import { SmallLinks } from '@/components/landing/site';
import { Logo } from '@/components/logo';
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-backdrop p-4">
      <Link href="/" className="rounded-lg"><Logo /></Link>
      <main id="main" className="w-full max-w-md animate-enter rounded-panel bg-raised p-6 shadow-lift sm:p-10">{children}</main>
      <SmallLinks />
    </div>
  );
}
