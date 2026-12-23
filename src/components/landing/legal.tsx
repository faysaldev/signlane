import Link from 'next/link';
import { SitePage } from './page';

export type LegalPart = readonly [title: string, paragraphs: string[], id?: string];
export function Legal({ title, intro, parts }: { title: string; intro: string; parts: readonly LegalPart[] }) {
  return (
    <SitePage title={title} intro={intro}>
      <div className="mx-auto max-w-2xl space-y-10 px-4">
        <p className="rounded-2xl bg-white p-5 text-sm"><strong className="font-medium">Draft.</strong> This text describes how the service works today. A lawyer still has to review it.</p>
        {parts.map(([t, ps, id]) => <section key={t} id={id} className="scroll-mt-28 space-y-3"><h2 className="text-2xl">{t}</h2>{ps.map((p) => <p key={p} className="text-menu">{p}</p>)}</section>)}
        <p className="text-menu">Questions? <Link className="underline" href="/contact">Write to us</Link>.</p>
      </div>
    </SitePage>
  );
}
