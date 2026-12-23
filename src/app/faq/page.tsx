import type { Metadata } from 'next';
import Link from 'next/link';
import { QuestionData, Questions, SitePage } from '@/components/landing/page';
import { BASICS, PLANS, SIGNERS } from '@/lib/faq';

export const metadata: Metadata = { title: 'Questions and answers', description: 'Answers about signing, sending, plans, payments and the safety of your documents.' };
const GROUPS = [['Signing and sending', BASICS], ['I was asked to sign', SIGNERS], ['Plans and payments', PLANS]] as const;
export default function FaqPage() {
  return (
    <SitePage title="Questions and answers" current="/faq" intro={<>Not here? Read the <Link className="underline" href="/help">help pages</Link> or <Link className="underline" href="/contact">write to us</Link>.</>}>
      <div className="mx-auto max-w-3xl space-y-14 px-4">{GROUPS.map(([title, items]) => <section key={title}><h2 className="mb-5 text-2xl">{title}</h2><Questions items={items} /></section>)}</div>
      <QuestionData items={GROUPS.flatMap(([, items]) => items)} />
    </SitePage>
  );
}
