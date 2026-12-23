import { CaretDownIcon } from '@phosphor-icons/react/dist/ssr';
import type { ReactNode } from 'react';
import type { Question } from '@/lib/faq';
import { SiteFooter, SiteHeader } from './site';

/** The frame of every public page besides the landing page. */
export function SitePage({ title, intro, current, children }: { title: string; intro?: ReactNode; current?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-frame"><SiteHeader current={current} />
      <main id="main" className="flex-1 pb-24">
        <div className="mx-auto max-w-3xl animate-enter px-4 pb-12 pt-16 text-center"><h1 className="mx-auto max-w-[680px] bg-linear-to-r from-black to-[#555] bg-clip-text pb-3 text-4xl text-balance text-transparent sm:text-6xl">{title}</h1>{intro && <p className="mx-auto mt-4 max-w-[560px] text-lg text-pretty text-muted-foreground">{intro}</p>}</div>
        {children}
      </main>
      <SiteFooter /></div>
  );
}
export const Questions = ({ items }: { items: readonly Question[] }) => <div className="space-y-2">{items.map(([q, a]) => <details key={q} className="group rounded-2xl bg-white px-6 shadow-soft"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-5 text-left font-medium">{q}<CaretDownIcon className="shrink-0 transition-transform duration-300 ease-enter group-open:rotate-180" /></summary><p className="pb-5 text-muted-foreground">{a}</p></details>)}</div>;
export const QuestionData = ({ items }: { items: readonly Question[] }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }) }} />;
