import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactForm } from '@/components/landing/contact';
import { SitePage } from '@/components/landing/page';

export const metadata: Metadata = { title: 'Contact', description: 'Ask a question, get help with your account, or report a problem.' };
export default function ContactPage() {
  return (
    <SitePage title="Write to us" current="/contact" intro="Ask a question, get help, or tell us what went wrong. We answer by email.">
      <div className="mx-auto max-w-xl space-y-6 px-4"><ContactForm />
        <p className="text-center text-sm text-muted-foreground">Asked to sign a document? The person who sent it knows best what it is about. For the rest, look in our <Link className="underline" href="/help">help pages</Link> and <Link className="underline" href="/faq">questions</Link>.</p></div>
    </SitePage>
  );
}
