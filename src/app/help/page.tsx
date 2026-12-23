import type { Metadata } from 'next';
import Link from 'next/link';
import { SitePage } from '@/components/landing/page';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Help', description: 'Short guides for signing a document, sending it to others, templates, proposals and teams.' };
const GUIDES: { id: string; title: string; steps: string[] }[] = [
  { id: 'sign', title: 'Sign a document yourself', steps: ['On the overview, choose or drop your file.', 'Add a signature, a date, text or a checkbox, and drag each one to its place.', 'Draw, type or upload your signature. You can save it for next time.', 'Finish the document, then download the signed copy.'] },
  { id: 'send', title: 'Send a document to others', steps: ['Open your file and choose to send it to others.', 'Add each person with their email address, and say whether they sign, approve or only get a copy.', 'Place the fields for each person. Everyone has their own colour.', 'Check the preview, then send. You have a few seconds to undo.', 'Follow every step under Agreements. You can send a link again, correct an address or cancel there.'] },
  { id: 'asked', title: 'Sign a document you received', steps: ['Open the link in the email. You do not need an account.', 'Enter the code from your email if the sender asked for one, and agree to sign electronically.', 'Fill in the marked fields. You can stop and go on later with the same link.', 'Finish. When everyone has signed, you get a copy by email.'] },
  { id: 'templates', title: 'Use a template', steps: ['Open Templates. Start from a ready made one, or make your own from a file.', 'Give each role a name, such as Tenant or Client, and place the fields for it.', 'Next time, choose the template, fill in who has each role, and send.'] },
  { id: 'bulk', title: 'Send one document to many people', steps: ['Make a template with one role.', 'Open Bulk send and upload a CSV file with names and email addresses.', 'Check the lines with a problem, then send the rest.', 'Each person gets their own copy, and you follow them in one list.'] },
  { id: 'proposals', title: 'Make a proposal', steps: ['Open Proposals and start a new one.', 'Add text, pictures and a price table. Lines can be optional, or let the client change the quantity.', 'Send it. The client reads, comments, accepts and signs on one page.', 'See when it was opened and how long each page was read.'] },
  { id: 'team', title: 'Work as a team', steps: ['Open Team and invite people by email.', 'An admin manages people and sees all documents. A member sends documents. A viewer only reads what is shared.', 'Add your logo and colour under Brand.'] },
  { id: 'check', title: 'Check a signed PDF', steps: ['Open “Check a signed PDF” at the bottom of this page.', 'Choose the file. It stays on your device.', 'You see whether the file is the one that was completed, or was changed afterwards.'] },
  { id: 'login', title: 'When you cannot log in', steps: ['Choose “Forgot password?” on the login page. The link in the email works for 1 hour.', 'No email? Look in your spam folder, and check that you typed the address of your account.', 'If you lost your phone, use one of your recovery codes in place of the 6 digit code.'] },
];
export default function HelpPage() {
  return (
    <SitePage title="How can we help?" current="/help" intro="Short guides for the things people do most.">
      <div className="mx-auto max-w-5xl px-4">
        <nav aria-label="Guides" className="flex flex-wrap justify-center gap-2">{GUIDES.map((g) => <a key={g.id} href={`#${g.id}`} className="rounded-full border bg-white px-4 py-2 text-sm transition-colors duration-200 hover:bg-segment">{g.title}</a>)}</nav>
        <div className="mt-12 grid gap-4 md:grid-cols-2">{GUIDES.map((g) => <section key={g.id} id={g.id} className="scroll-mt-28 rounded-card bg-white p-8 shadow-soft"><h2 className="text-xl">{g.title}</h2><ol className="mt-4 list-decimal space-y-2 pl-5 text-muted-foreground">{g.steps.map((s) => <li key={s} className="pl-1">{s}</li>)}</ol></section>)}
          <section className="flex flex-col items-start justify-center rounded-card bg-backdrop p-8"><h2 className="text-xl">Still stuck?</h2><p className="mt-2 text-[#44453e]">Tell us what you wanted to do and what happened.</p><div className="mt-5 flex flex-wrap gap-2"><Button asChild><Link href="/contact">Write to us</Link></Button><Button asChild variant="outline"><Link href="/faq">Read the questions</Link></Button></div></section></div>
      </div>
    </SitePage>
  );
}
