import { APP_NAME } from '@/shared';
import { cn } from 'cn';
import Link from 'next/link';
import { Logo } from '@/components/logo';
import { HeaderAccount } from './account';
const LINKS = [['/#how', 'How it works', 'hidden md:block'], ['/pricing', 'Pricing', ''], ['/help', 'Help', 'hidden sm:block'], ['/contact', 'Contact', 'hidden md:block']] as const;
export const SiteHeader = ({ current }: { current?: string }) => (
  <header className="sticky top-4 z-30 mx-auto mt-4 flex w-[calc(100%-2rem)] max-w-3xl items-center justify-between rounded-2xl border border-white bg-white/70 p-2 pl-4 shadow-soft backdrop-blur-xl">
    <Link href="/" className="min-w-0 rounded-lg"><Logo className="max-sm:h-7" /></Link>
    <nav aria-label="Main" className="flex shrink-0 items-center gap-1 text-sm">{LINKS.map(([href, label, show]) => <Link key={href} href={href} aria-current={current === href ? 'page' : undefined} className={cn('rounded-lg px-3 py-2 hover:bg-segment', current === href && 'bg-segment', show)}>{label}</Link>)}<HeaderAccount /></nav>
  </header>
);
const COLUMNS = [
  ['Product', [['/#how', 'How it works'], ['/use-cases', 'Use cases'], ['/template-gallery', 'Templates'], ['/demo', 'See it work'], ['/connected-apps', 'Connected apps'], ['/compare', 'Compare'], ['/pricing', 'Pricing'], ['/verify', 'Check a signed PDF'], ['/changelog', 'What is new']]],
  ['Support', [['/help', 'Help'], ['/faq', 'Questions and answers'], ['/contact', 'Contact'], ['/status', 'Service status']]],
  ['Company', [['/about', 'About'], ['/security', 'Security'], ['/privacy', 'Privacy'], ['/privacy#cookies', 'Cookies'], ['/terms', 'Terms'], ['/refunds', 'Cancelling and refunds']]],
] as const;
export const SiteFooter = () => (
  <footer className="mx-auto w-full max-w-6xl px-4 py-14 text-sm text-muted-foreground">
    <div className="flex flex-wrap justify-between gap-10"><div className="space-y-3"><Logo /><p>© 2026 {APP_NAME}</p></div>
      <nav aria-label="More" className="grid grid-cols-2 gap-x-12 gap-y-8 sm:grid-cols-3">{COLUMNS.map(([title, links]) => <div key={title}><p className="font-medium text-foreground">{title}</p><ul className="mt-2">{links.map(([href, label]) => <li key={href}><Link className="inline-block py-1.5 hover:underline" href={href}>{label}</Link></li>)}</ul></div>)}</nav></div>
  </footer>
);
/** Below the login and link pages, which have no header. */
export const SmallLinks = () => <nav aria-label="More" className="flex max-w-xl flex-wrap justify-center gap-x-5 text-sm">{[['/', 'Start page'], ['/about', 'About'], ['/use-cases', 'Use cases'], ['/template-gallery', 'Templates'], ['/pricing', 'Pricing'], ['/changelog', 'What is new'], ['/help', 'Help'], ['/faq', 'Questions'], ['/contact', 'Contact'], ['/security', 'Security'], ['/privacy', 'Privacy'], ['/terms', 'Terms']].map(([href, label]) => <Link key={href} href={href!} className="py-1.5 hover:underline">{label}</Link>)}</nav>;
