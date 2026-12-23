import type { Metadata } from 'next';
import Link from 'next/link';
import { SitePage } from '@/components/landing/page';

export const metadata: Metadata = { title: 'Security', description: 'How your documents, signatures and account are protected, and how to report a problem.' };
const PARTS: [string, string[]][] = [
  ['Your files', ['Files sit in private storage. A link to a file is made only after we check that you may open it, and stops working after five minutes.', 'The original is never changed. We check its fingerprint before we build the signed copy.', 'Our server builds the signed PDF. We never accept a signed file made in a browser.']],
  ['Every signature', ['Each person gets their own private link. The sender can ask for a code by email as well.', 'We record who opened, agreed and signed, and when, with the IP address and device. This is printed on the certificate.', 'The finished PDF carries a digital seal, so a later change can be found.']],
  ['Your account', ['Passwords are stored in a scrambled form that cannot be turned back.', 'You can add two factor login, or log in with your face or fingerprint.', 'You see the devices that are logged in, and can log them out.']],
  ['Your team', ['Each person has a role, and the server checks it on every request.', 'Owners and admins see a history of changes to people and settings.', 'Large teams can use single sign on, retention rules and legal hold.']],
];
export default function SecurityPage() {
  return (
    <SitePage title="How we keep documents safe" current="/security" intro="What we do, in plain words.">
      <div className="mx-auto max-w-5xl px-4">
        <div className="grid gap-4 sm:grid-cols-2">{PARTS.map(([t, items]) => <section key={t} className="rounded-card bg-white p-8 shadow-soft"><h2 className="text-xl">{t}</h2><ul className="mt-4 list-disc space-y-2 pl-5 text-muted-foreground">{items.map((x) => <li key={x}>{x}</li>)}</ul></section>)}</div>
        <section className="mt-4 rounded-card bg-backdrop p-8"><h2 className="text-xl">Found a security problem?</h2><p className="mt-2 text-[#44453e]">Tell us on the <Link className="underline" href="/contact">contact page</Link> and choose “A security problem”. Say what you did and what you saw. Please do not open other people’s documents or share the problem before we have fixed it.</p><p className="mt-3 text-[#44453e]">Want to check a file? Use <Link className="underline" href="/verify">Check a signed PDF</Link>. The file stays on your device.</p></section>
      </div>
    </SitePage>
  );
}
