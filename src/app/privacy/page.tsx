import type { Metadata } from 'next';
import { Legal, type LegalPart } from '@/components/landing/legal';

export const metadata: Metadata = { title: 'Privacy', robots: { index: false } };
const PARTS: LegalPart[] = [
  ['What we store about you', ['Your name, email address, a scrambled form of your password, the signatures you save, your settings, and the devices you are logged in on.', 'The documents you upload, the fields you add, and the contacts, templates and proposals you make.', 'If you pay for a plan, Stripe handles the payment. We never see or store your card number.']],
  ['When you sign something', ['We store your name and email address as the sender entered them, your answers and your signature.', 'We record what you did and when, with your IP address and device, as proof of signing. This record is shown to the sender and printed on the certificate that everyone involved receives.']],
  ['When you send something', ['You give us the names and email addresses of other people. Only add people who expect a document from you, or have a reason to get one.', 'If you read a proposal, the sender can see when you opened it and how long each page was open.']],
  ['When you write to us', ['The contact page sends us your name, email address and message, so that we can answer.']],
  ['Who can see your documents', ['You, the people you send them to, and in a team its owner, its admins and the people they are shared with.', 'Documents and signatures sit in private storage. Links to them stop working after a few minutes.', 'If your team connects another app, we send that app what the connection needs.']],
  ['How long we keep things', ['You can delete documents that were never sent. That removes the original and the signed file from our storage.', 'Sent documents and their records are kept, because everyone who signed relies on them. A team can set its own rules for how long they are kept.']],
  ['Cookies', ['We use one cookie that keeps you logged in, one for each document you open from a signing link, and a short lived one during two factor login.', 'Your browser also keeps a few choices and unsent answers on your device, so your work is not lost without a connection.', 'We do not use advertising or tracking cookies.'], 'cookies'],
  ['Your choices', ['In settings you can change your name, end a login on another device, and delete your account. The account is removed after 14 days, with everything only you own. Copies that other people received stay with them.', 'A team owner can download the data of the team.', 'For anything else, such as a copy of your data, write to us and choose “Privacy and my data”.']],
];
export default function Page() { return <Legal title="Privacy" intro="What we store, why, and who can see it." parts={PARTS} />; }
