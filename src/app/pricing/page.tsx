import { TRIAL_DAYS } from '@/shared';
import { CaretDownIcon } from '@phosphor-icons/react/dist/ssr';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Pricing } from '@/components/landing/pricing';
import { SiteFooter, SiteHeader } from '@/components/landing/site';

export const metadata: Metadata = { title: 'Pricing', description: `Plans for signing and sending documents. Try every Business feature for ${TRIAL_DAYS} days without a card.` };
const FAQ = [
  ['Do I need a card to try it?', `No. A new account gets every Business feature for ${TRIAL_DAYS} days. You choose a plan only if you want to keep them.`],
  ['What happens when the trial ends?', 'You move to the Free plan. Your documents, templates and signatures stay where they are.'],
  ['What counts as a document?', 'Each envelope you send counts once, however many files and people are in it. Envelopes you receive to sign are free.'],
  ['Can I cancel?', 'Yes, at any time on the billing page. You keep the plan until the end of the period you paid for.'],
  ['Can I change the number of people?', 'Yes. Add or remove seats on the billing page. The cost is adjusted for the rest of the period.'],
  ['How do I pay?', 'By card on Stripe’s secure page. We never see or store your card number.'],
];
export default function PricingPage() {
  return (
    <div className="overflow-x-clip bg-frame"><SiteHeader current="/pricing" />
      <main id="main"><section className="mx-auto max-w-7xl px-4 pb-20 pt-16 text-center"><h1 className="mx-auto max-w-[680px] animate-enter bg-linear-to-r from-black to-[#555] bg-clip-text pb-3 text-4xl text-transparent sm:text-6xl">Start free, pay when your team grows</h1><p className="mx-auto mt-6 max-w-[560px] text-lg text-muted-foreground">Try every Business feature for {TRIAL_DAYS} days. No card needed.</p><div className="mt-12 text-left"><Pricing /></div></section>
        <section className="mx-auto max-w-3xl px-4 pb-24"><h2 className="text-center text-3xl sm:text-5xl">Questions</h2><div className="mt-12 space-y-2">{FAQ.map(([q, a]) => <details key={q} className="group rounded-2xl bg-white px-6 shadow-soft"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-5 font-medium">{q}<CaretDownIcon className="shrink-0 transition-transform duration-300 ease-enter group-open:rotate-180" /></summary><p className="pb-5 text-muted-foreground">{a}</p></details>)}</div></section></main>
      <SiteFooter /></div>
  );
}
