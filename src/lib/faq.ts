import { TRIAL_DAYS } from '@/shared';

export type Question = readonly [question: string, answer: string];
export const BASICS: Question[] = [
  ['Which files can I sign?', 'PDF, Word, Excel, PowerPoint, JPEG and PNG files of up to 50 MB and 500 pages. We turn them into a PDF. Files that need a password have to be unlocked first.'],
  ['Does signing change my original file?', 'No. The original is stored as you uploaded it. Your signature goes into a separate copy, and you can download both.'],
  ['Can I send a document to someone else to sign?', 'Yes. Add their names and emails, mark where each person signs, and send. You choose the order, and you can follow every step.'],
  ['Do the people I send to need an account?', 'No. They open a private link from their email and sign in the browser, on a computer or a phone.'],
  ['How can I tell that a signed PDF was not changed?', 'Use our free check page. It compares the fingerprint of your file with the one we recorded when the document was completed.'],
  ['Who can see my documents?', 'You, the people you send them to, and in a team its owner and admins. Files sit in private storage, and each download link stops working after five minutes.'],
  ['Can I use my real signature?', 'Yes. Draw it with a finger or mouse, or upload a photo of it on white paper. We remove the background.'],
  ['How do I protect my account?', 'Turn on two factor login in settings. You will need a code from your phone as well as your password.'],
  ['Can I delete my documents?', 'Documents you sign yourself can be deleted at any time, including the signed copy. Documents you sent to others are kept, because they are a record for everyone who signed.'],
];
export const PLANS: Question[] = [
  ['Do I need a card to try it?', `No. A new account gets every Business feature for ${TRIAL_DAYS} days. You choose a plan only if you want to keep them.`],
  ['What happens when the trial ends?', 'You move to the Free plan. Your documents, templates and signatures stay where they are.'],
  ['What counts as a document?', 'Each envelope you send counts once, however many files and people are in it. Envelopes you receive to sign are free.'],
  ['Can I cancel?', 'Yes, at any time on the billing page. You keep the plan until the end of the period you paid for.'],
  ['Can I change the number of people?', 'Yes. Add or remove seats on the billing page. The cost is adjusted for the rest of the period.'],
  ['How do I pay?', 'By card on Stripe’s secure page. We never see or store your card number.'],
  ['Who do I ask about a payment or a refund?', 'Write to us on the contact page from the email address of your account, and choose “Plans, payments and refunds”. The page about cancelling and refunds, at the bottom of this site, says how it works.'],
];
export const SIGNERS: Question[] = [
  ['Someone sent me a document. Is the email real?', 'The email names the person who sent the document. If you do not know them or did not expect it, ask them in another way before you open the link.'],
  ['Can I stop halfway and finish later?', 'Yes. Your answers are kept. Open the link from your email again, on any device, and go on where you stopped.'],
  ['What if I do not agree with the document?', 'Choose to decline and give a reason, or ask the sender a question on the page before you sign.'],
  ['My link does not work. What now?', 'The link may have expired, or the sender may have cancelled or replaced the document. Ask the sender to send it again.'],
  ['Do I get a copy?', 'Yes. When everyone has signed, each person gets the finished document by email.'],
];
