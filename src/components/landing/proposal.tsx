'use client';
import { useState } from 'react';

const money = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
const FIXED = [['Page design', 'Six pages, two rounds of changes', 2350], ['Build and launch', 'Tested on phones and computers', 3180]] as const;
const EXTRAS = [['Photo day', 'One day at your office', 645], ['Second language', 'All six pages', 890]] as const;
/** A small proposal to try: the total follows the options, as it does for a real client. */
export function ProposalDemo() {
  const [chosen, setChosen] = useState<readonly string[]>(['Photo day']);
  const total = [...FIXED, ...EXTRAS.filter(([name]) => chosen.includes(name))].reduce((n, [, , price]) => n + price, 0);
  return (
    <figure>
      <div className="rounded-panel bg-frame p-3 sm:p-4"><div className="rounded-card bg-white p-5 shadow-soft sm:p-8">
        <p className="text-sm text-muted-foreground">Proposal for Harlow Studio</p><p className="mt-1 text-2xl font-medium">A new website</p>
        <ul className="mt-6 divide-y divide-dashed divide-input">
          {FIXED.map(([name, text, price]) => <li key={name} className="flex items-start gap-4 py-3"><span className="min-w-0 flex-1"><span className="block font-medium">{name}</span><span className="block text-sm text-muted-foreground">{text}</span></span><span className="tabular-nums">{money(price)}</span></li>)}
          {EXTRAS.map(([name, text, price]) => <li key={name}><label className="flex cursor-pointer items-start gap-3 py-3"><input type="checkbox" checked={chosen.includes(name)} onChange={(e) => setChosen(e.target.checked ? [...chosen, name] : chosen.filter((n) => n !== name))} className="mt-0.5 size-5 shrink-0 accent-[#1d2927]" /><span className="min-w-0 flex-1"><span className="block font-medium">{name}</span><span className="block text-sm text-muted-foreground">{text}, optional</span></span><span className="tabular-nums">{money(price)}</span></label></li>)}
        </ul>
        <p className="mt-2 flex items-baseline justify-between gap-4 rounded-2xl bg-tile p-4"><span className="font-medium">Total</span><output aria-live="polite" className="text-2xl font-medium tabular-nums">{money(total)}</output></p>
      </div></div>
      <figcaption className="mt-4 text-center text-sm text-muted-foreground">Try the two options. The names and prices are made up.</figcaption>
    </figure>
  );
}
