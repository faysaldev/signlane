import { APP_NAME } from '@/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SitePage } from '@/components/landing/page';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Templates', description: `Ready made agreements in ${APP_NAME}: confidentiality, home lease, job offer and services. Each has its signature fields in place.` };
/** The same four as in the app, from src/envelopes/ready.ts on the server. */
const READY = [
  { title: 'Mutual non disclosure agreement', text: 'Two sides share private information and agree to keep it safe.', roles: 'First party and second party', parts: ['What is confidential', 'What each party promises', 'When the law requires disclosure', 'Return of information', 'How long this lasts', 'No other rights'] },
  { title: 'Home lease agreement', text: 'A landlord rents a home to a tenant for a fixed time.', roles: 'Landlord and tenant', parts: ['The home', 'Rent and deposit', 'Looking after the home', 'Visits', 'Sharing and subletting', 'Ending the lease'] },
  { title: 'Job offer letter', text: 'An employer offers a job and the candidate accepts it.', roles: 'Employer and candidate', parts: ['Our offer', 'Pay and benefits', 'Before you start', 'Working together', 'Accepting'] },
  { title: 'Service agreement', text: 'A provider does work for a client at an agreed price.', roles: 'Provider and client', parts: ['The work', 'Payment', 'What the client provides', 'Ownership', 'Confidentiality', 'Responsibility', 'Ending the agreement'] },
];
export default function GalleryPage() {
  return (
    <SitePage title="Start from a template" current="/template-gallery" intro="Four agreements in plain words, with the blanks and signature fields already in place.">
      <div className="mx-auto max-w-5xl px-4">
        <p className="mx-auto mb-8 max-w-2xl rounded-2xl bg-warn-soft p-5 text-center text-sm">These are examples. No lawyer has checked them, and rules differ by country. Have one read them before you use them.</p>
        <div className="grid gap-4 md:grid-cols-2">{READY.map((r) => <section key={r.title} className="flex flex-col rounded-card bg-white p-8 shadow-soft"><h2 className="text-2xl text-balance">{r.title}</h2><p className="mt-2 text-muted-foreground">{r.text}</p><p className="mt-4 text-sm"><span className="font-medium">Signed by</span> {r.roles}</p>
          <h3 className="mt-6 text-sm font-medium">What is in it</h3><ul className="mt-2 flex flex-wrap gap-2">{r.parts.map((p) => <li key={p} className="rounded-full bg-tile px-3 py-1 text-sm">{p}</li>)}</ul></section>)}</div>
        <p className="mx-auto mt-10 max-w-2xl text-center text-muted-foreground">To use one, create an account, open Templates and choose Ready made templates. You can change every word, or make a template from your own PDF.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2"><Button asChild size="lg"><Link href="/signup">Create an account</Link></Button><Button asChild size="lg" variant="outline"><Link href="/use-cases">See use cases</Link></Button></div>
      </div>
    </SitePage>
  );
}
