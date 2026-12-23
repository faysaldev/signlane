import { APP_NAME } from '@/shared';
import { CheckIcon, MinusIcon } from '@phosphor-icons/react/dist/ssr';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SitePage } from '@/components/landing/page';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Compare ways to sign', description: `Printing and scanning, a picture of a signature in a PDF, and ${APP_NAME}, side by side.` };
const WAYS = ['Print and scan', 'A picture in a PDF', APP_NAME];
/** Yes, no, or a few words. */
const ROWS: [string, boolean | string, boolean | string, boolean | string][] = [
  ['Needs a printer or scanner', 'Yes', 'No', 'No'],
  ['Works on a phone', 'With a photo of the page', 'With the right app', true],
  ['Several people sign in the order you choose', 'You pass the file on', 'You pass the file on', true],
  ['You see who has opened and signed', false, false, true],
  ['Reminders go out by themselves', false, false, true],
  ['A record of who signed, and when', false, false, true],
  ['A later change to the file can be found', false, false, true],
  ['Your original file stays as it was', true, 'Only if you keep a copy', true],
  ['Costs nothing', 'Paper and ink', true, 'Free plan, then paid plans'],
];
const Cell = ({ v }: { v: boolean | string }) => (typeof v === 'string' ? <>{v}</> : v ? <><CheckIcon size={20} weight="bold" className="text-good" /><span className="sr-only">Yes</span></> : <><MinusIcon size={20} className="text-menu" /><span className="sr-only">No</span></>);
export default function ComparePage() {
  return (
    <SitePage title="Three ways to sign a PDF" current="/compare" intro="What you get with each one, and when the simple way is enough.">
      <div className="mx-auto max-w-5xl px-4">
        <div role="region" aria-label="Comparison" tabIndex={0} className="relative overflow-x-auto rounded-card bg-white p-2 shadow-soft outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-4">
          <table className="w-full min-w-[640px] text-left text-sm sm:text-base"><thead><tr><td className="w-1/3 p-4" />{WAYS.map((w, i) => <th key={w} scope="col" className={i === 2 ? 'rounded-t-2xl bg-tile p-4 font-medium' : 'p-4 font-medium'}>{w}</th>)}</tr></thead>
            <tbody>{ROWS.map(([label, ...cells], r) => <tr key={label} className="[&>*]:border-t"><th scope="row" className="p-4 font-normal">{label}</th>{cells.map((v, i) => <td key={i} className={i === 2 ? `bg-tile p-4 ${r === ROWS.length - 1 ? 'rounded-b-2xl' : ''}` : 'p-4 text-muted-foreground'}><Cell v={v} /></td>)}</tr>)}</tbody></table>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <section className="rounded-card bg-white p-8 shadow-soft"><h2 className="text-xl">When a picture is enough</h2><p className="mt-2 text-muted-foreground">For a form nobody will ever question, placing a picture of your signature works. The other side cannot check who placed it or when.</p></section>
          <section className="rounded-card bg-white p-8 shadow-soft"><h2 className="text-xl">When proof matters</h2><p className="mt-2 text-muted-foreground">For a lease, a job offer or a contract, the certificate shows each step, and the free check page tells anyone whether the file was changed.</p></section></div>
        <p className="mx-auto mt-10 max-w-2xl text-center text-muted-foreground">Looking at another signing service? Try the same document in both. The trial needs no card, and you can download everything you sign.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2"><Button asChild size="lg"><Link href="/signup">Sign your first PDF</Link></Button><Button asChild size="lg" variant="outline"><Link href="/pricing">Compare the plans</Link></Button></div>
      </div>
    </SitePage>
  );
}
