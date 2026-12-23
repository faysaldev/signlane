import { APP_NAME } from '@/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SitePage } from '@/components/landing/page';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'About', description: `What ${APP_NAME} is, who it is for, and the rules we follow when we build it.` };
const RULES = [
  ['Your original is yours', 'We never change the file you upload. The signed copy is a separate document, and you can download both.'],
  ['Signing is for everyone', 'The person who signs needs no account, no app and no training. The page works on a phone and with only a keyboard.'],
  ['Proof, not promises', 'Each finished document has a certificate, and anyone can check for free whether a copy was changed.'],
  ['Plain words', 'We say what happened and what to do next, without legal or technical language where we can avoid it.'],
];
export default function AboutPage() {
  return (
    <SitePage title={`About ${APP_NAME}`} current="/about" intro={`${APP_NAME} takes a document from first draft to final signature, in one place.`}>
      <div className="mx-auto max-w-5xl px-4">
        <p className="mx-auto max-w-2xl text-lg text-pretty text-muted-foreground">You can sign a file yourself, send it to the people who need to sign, or write a proposal that your client reads, accepts and signs on one page. It is made for people who work alone and for teams that send the same documents again and again.</p>
        <h2 className="mt-16 text-center text-3xl">The rules we follow</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">{RULES.map(([t, x]) => <section key={t} className="rounded-card bg-white p-8 shadow-soft"><h3 className="text-xl">{t}</h3><p className="mt-2 text-muted-foreground">{x}</p></section>)}</div>
        <div className="mt-12 flex flex-wrap justify-center gap-2"><Button asChild size="lg"><Link href="/signup">Sign your first PDF</Link></Button><Button asChild size="lg" variant="outline"><Link href="/contact">Write to us</Link></Button></div>
      </div>
    </SitePage>
  );
}
