import { APP_NAME } from '@/shared';
import type { Metadata } from 'next';
import { SitePage } from '@/components/landing/page';

export const metadata: Metadata = { title: 'What is new', description: `Changes to ${APP_NAME}, newest first.` };
/** Newest first. Add an entry when something people notice goes live. */
const ENTRIES = [
  { date: '2026-12-23', day: '23 December 2026', title: `${APP_NAME} is online`, groups: [
    ['New', ['Name your signatures and choose the one that is used first.', 'Choose your time zone, your signing language and which emails you get.', 'Bring in contacts from a CSV file, and search your files, agreements and templates.', 'Try an automation before you switch it on.', 'Sign a PDF yourself, or send it to others in the order you choose.', 'Write proposals with options and a price table, and have them signed on the same page.', 'Agree on changes to the text with the other side before anyone signs.', 'Check for free whether a signed PDF was changed.', 'Pages for help, questions, use cases and templates.']],
    ['Better', ['A document shows its pages while it loads, and a new field lands in an empty spot.', 'Lists show the subject you gave an agreement.', 'Before you remove a person, you decide what happens to their fields.', 'Pick a day and a time, or one of three quick choices, to send later.', 'The side menu is shorter. Sales and Manage open when you need them.', 'The account menu always shows your workspace, role and plan.']],
    ['Fixed', ['Saving works again on the public website.', 'The certificate shows the internet address of the person who signed, not that of our own server.']],
  ] },
] as const;
export default function ChangelogPage() {
  return (
    <SitePage title="What is new" current="/changelog" intro="Changes you will notice, newest first.">
      <div className="mx-auto max-w-3xl space-y-4 px-4">{ENTRIES.map((e) => <article key={e.date} className="rounded-card bg-white p-8 shadow-soft"><time dateTime={e.date} className="text-sm text-muted-foreground">{e.day}</time><h2 className="mt-1 text-2xl">{e.title}</h2>
        {e.groups.map(([name, items]) => <section key={name} className="mt-6"><h3 className="font-medium">{name}</h3><ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted-foreground">{items.map((t) => <li key={t}>{t}</li>)}</ul></section>)}</article>)}</div>
    </SitePage>
  );
}
