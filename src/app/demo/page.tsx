import type { Metadata } from 'next';
import Link from 'next/link';
import { HeroDemo } from '@/components/landing/demo';
import { SitePage } from '@/components/landing/page';
import { ProposalDemo } from '@/components/landing/proposal';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'See it work', description: 'A moving tour of the app and a small proposal you can try, without an account.' };
const TOUR = [['Choose a file', 'A PDF, a Word file or a picture. Drop it on the page or pick it.'], ['Place the fields', 'Drag a signature, a date or a checkbox to its place, for you or for each person.'], ['Send or finish', 'Each person gets a private link. You follow every step until the signed copy is ready.']];
export default function DemoPage() {
  return (
    <SitePage title="See it work" current="/demo" intro="Look around first. You need no account for this page.">
      <div className="mx-auto max-w-7xl px-4 text-center"><HeroDemo /><p className="mt-4 text-sm text-muted-foreground">An example workspace. The names and amounts are made up.</p></div>
      <ol className="mx-auto mt-14 grid max-w-5xl gap-4 px-4 md:grid-cols-3">{TOUR.map(([t, x], i) => <li key={t} className="rounded-card bg-white p-8 shadow-soft"><h2 className="text-xl">{i + 1}. {t}</h2><p className="mt-2 text-muted-foreground">{x}</p></li>)}</ol>
      <section className="mx-auto mt-24 grid max-w-6xl items-center gap-10 px-4 md:grid-cols-2"><div><h2 className="text-3xl text-balance sm:text-5xl">Be the client for a minute</h2><p className="mt-5 max-w-md text-pretty text-muted-foreground">This is what someone sees who gets a proposal from you. Choose an option and watch the total change.</p></div><ProposalDemo /></section>
      <div className="mt-16 flex flex-wrap justify-center gap-2 px-4"><Button asChild size="lg"><Link href="/signup">Try it with your own file</Link></Button><Button asChild size="lg" variant="outline"><Link href="/help">Read the guides</Link></Button></div>
    </SitePage>
  );
}
