import { APP_NAME } from '@/shared';
import { cn } from 'cn';
import Link from 'next/link';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
const LINKS = [['/#how', 'How it works', 'hidden md:block'], ['/pricing', 'Pricing', ''], ['/#questions', 'Questions', 'hidden md:block']] as const;
export const SiteHeader = ({ current }: { current?: string }) => (
  <header className="sticky top-4 z-30 mx-auto mt-4 flex w-[calc(100%-2rem)] max-w-3xl items-center justify-between rounded-2xl border border-white bg-white/70 p-2 pl-4 shadow-soft backdrop-blur-xl">
    <Link href="/" className="min-w-0 rounded-lg"><Logo className="max-sm:h-7" /></Link>
    <nav aria-label="Main" className="flex shrink-0 items-center gap-1 text-sm">{LINKS.map(([href, label, show]) => <Link key={href} href={href} aria-current={current === href ? 'page' : undefined} className={cn('rounded-lg px-3 py-2 hover:bg-segment', current === href && 'bg-segment', show)}>{label}</Link>)}<Button asChild variant="dark"><Link href="/login">Log in</Link></Button></nav>
  </header>
);
export const SiteFooter = () => <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-10 text-sm text-muted-foreground"><Logo /><nav aria-label="More" className="flex flex-wrap gap-5"><Link className="hover:underline" href="/pricing">Pricing</Link><Link className="hover:underline" href="/verify">Check a signed PDF</Link><Link className="hover:underline" href="/privacy">Privacy</Link><Link className="hover:underline" href="/terms">Terms</Link></nav><span>© 2026 {APP_NAME}</span></footer>;
