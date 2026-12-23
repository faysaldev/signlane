import type { Metadata } from 'next';
import { Legal, type LegalPart } from '@/components/landing/legal';
import { APP_NAME, TRIAL_DAYS } from '@/shared';

export const metadata: Metadata = { title: 'Terms', robots: { index: false } };
const PARTS: LegalPart[] = [
  ['What the service does', [`${APP_NAME} lets you upload documents, sign them, send them to others for signature, and make proposals.`, 'We provide the tools. We are not a party to the documents you sign or send, and we do not give legal advice.']],
  ['Your account', ['Use your own name and an email address you can read. Keep your password to yourself, and tell us if someone else used your account.', 'In a team, the owner decides who joins and what each person may do.']],
  ['Your documents', ['Your documents stay yours. We use them only to run the service for you.', 'You are responsible for what you upload and send, and for having the right to do so.']],
  ['Electronic signatures', ['Everyone is asked to agree before they sign electronically, and can decline.', 'Some documents need another form by law, such as a handwritten signature or a notary. Which ones differs by country. Check this before you rely on an electronic signature.']],
  ['What is not allowed', ['Do not use the service to deceive people, to send unwanted messages, to share harmful files, or to sign for someone else without their permission.', 'Do not try to open other people’s documents or to overload the service.', 'We may stop an account that does this.']],
  ['Plans and payments', [`A new account gets every Business feature for ${TRIAL_DAYS} days, without a card. After that it moves to the Free plan, unless you choose another one.`, 'Paid plans renew until you cancel. You can cancel at any time on the billing page, and keep the plan until the end of the period you paid for.']],
  ['When you stop', ['You can stop using the service at any time. Download the documents you need first.', 'Documents that others signed are kept, because they are a record for everyone involved.']],
  ['Changes', ['The service and these terms can change. The current text is always on this page.']],
];
export default function Page() { return <Legal title="Terms" intro="The rules for using the service, in plain words." parts={PARTS} />; }
