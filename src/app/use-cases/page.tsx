import { APP_NAME } from '@/shared';
import { BriefcaseIcon, HandshakeIcon, HouseLineIcon, IdentificationCardIcon } from '@phosphor-icons/react/dist/ssr';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SitePage } from '@/components/landing/page';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Use cases', description: `How property managers, hiring teams, sales teams and freelancers use ${APP_NAME} to send and sign their documents.` };
const CASES = [
  { id: 'property', icon: HouseLineIcon, title: 'Property', text: 'A lease often needs several tenants, a guarantor and the landlord.', steps: ['Save the lease as a template with a field for each person.', 'Choose who signs first. The landlord gets it when every tenant is done.', 'Reminders go out by themselves until everyone has signed.'] },
  { id: 'hiring', icon: IdentificationCardIcon, title: 'Hiring', text: 'Each new person gets the same letter with a different name, date and salary.', steps: ['Make the offer letter a template once.', 'Send it to one person, or to a whole list from a spreadsheet.', 'See who has opened it and who has signed.'] },
  { id: 'sales', icon: HandshakeIcon, title: 'Sales', text: 'The price, the terms and the signature belong in one place.', steps: ['Write a proposal with a price table and options.', 'Your client chooses options, asks questions and signs on one page.', 'The finished copy has the choices and the total that were signed.'] },
  { id: 'freelance', icon: BriefcaseIcon, title: 'Freelance work', text: 'Agree on the work before you start it.', steps: ['Begin with a ready made service or confidentiality agreement.', 'Fill in the work, the dates and the price.', 'Sign it yourself and send it to your client. They need no account.'] },
];
export default function UseCasesPage() {
  return (
    <SitePage title="From lease to job offer" current="/use-cases" intro="Four kinds of work where the same paper goes out again and again, and how to send it.">
      <div className="mx-auto max-w-5xl px-4">
        <div className="grid gap-4 md:grid-cols-2">{CASES.map((c) => <section key={c.id} id={c.id} className="scroll-mt-28 rounded-card bg-white p-8 shadow-soft"><c.icon size={30} /><h2 className="mt-5 text-2xl">{c.title}</h2><p className="mt-2 text-muted-foreground">{c.text}</p>
          <ol className="mt-6 space-y-3">{c.steps.map((s, i) => <li key={s} className="flex gap-3"><span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-tile text-xs font-medium">{i + 1}</span>{s}</li>)}</ol></section>)}</div>
        <p className="mt-10 text-center text-muted-foreground">Proposals and sending from a spreadsheet are part of the Business plan. <Link className="underline" href="/pricing">Compare the plans</Link>.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2"><Button asChild size="lg"><Link href="/signup">Sign your first PDF</Link></Button><Button asChild size="lg" variant="outline"><Link href="/template-gallery">See the templates</Link></Button></div>
      </div>
    </SitePage>
  );
}
