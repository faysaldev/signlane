import { TRIAL_DAYS } from '@/shared';
import type { Metadata } from 'next';
import { Legal, type LegalPart } from '@/components/landing/legal';

export const metadata: Metadata = { title: 'Cancelling and refunds', robots: { index: false }, description: 'How to cancel a plan, what you keep, and how to ask for money back.' };
const PARTS: LegalPart[] = [
  ['Try it first', [`A new account gets every Business feature for ${TRIAL_DAYS} days without a card. When the trial ends you move to the Free plan by yourself, and nothing is charged.`]],
  ['How to cancel', ['The owner of a workspace can cancel at any time under Plan and billing. You do not have to write to us or give a reason.', 'You keep the plan until the end of the period you paid for. After that the workspace moves to the Free plan, and there are no more payments.']],
  ['What you keep', ['Your documents, templates and signatures stay where they are. You can still open and download everything that was signed.', 'Features that are not part of the Free plan stop until you choose a plan again.']],
  ['Asking for money back', ['Refunds are not automatic. Write to us on the contact page, choose “Plans, payments and refunds”, and use the email address of your account. Say which payment it is about and what went wrong.', 'We answer by email. If we return a payment, Stripe sends it to the card you paid with.', 'Rights that the law of your country gives you always apply, whatever this page says.']],
  ['Payments to other people', ['A deposit that you paid after accepting a proposal went to the business that sent the proposal, not to us. Ask that business about it.']],
];
export default function Page() { return <Legal title="Cancelling and refunds" intro="How to stop a plan, and how to ask for a payment back." parts={PARTS} />; }
