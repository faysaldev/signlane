import { APP_NAME, PROVIDERS } from '@/shared';
import { CalculatorIcon, ChatCircleTextIcon, CodeIcon, FolderOpenIcon, UsersThreeIcon } from '@phosphor-icons/react/dist/ssr';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SitePage } from '@/components/landing/page';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Connected apps', description: `The apps ${APP_NAME} works with, for files, messages, customers and invoices, and the tools for developers.` };
const GROUPS = [
  { icon: FolderOpenIcon, title: 'Your files', apps: ['google', 'dropbox', 'onedrive'] },
  { icon: ChatCircleTextIcon, title: 'Team messages', apps: ['slack'] },
  { icon: UsersThreeIcon, title: 'Customers', apps: ['hubspot', 'salesforce'] },
  { icon: CalculatorIcon, title: 'Invoices', apps: ['quickbooks', 'xero'] },
] as const;
const CODE = [['API', 'Upload files, send them for signature and fetch the signed PDFs from your own software.'], ['Webhooks', 'Get a signed message at your address when something is sent, opened, signed or declined.'], ['Signing on your site', 'Show the signing page in a frame on a site you choose.'], ['Zapier, Make and similar tools', 'They work with the same key and webhooks.']];
export default function ConnectedAppsPage() {
  return (
    <SitePage title="Works with the apps you use" current="/connected-apps" intro="Bring files in, send signed copies out, and tell the rest of your team.">
      <div className="mx-auto max-w-5xl px-4">
        <div className="grid gap-4 md:grid-cols-2">{GROUPS.map((g) => <section key={g.title} className="rounded-card bg-white p-8 shadow-soft"><g.icon size={30} /><h2 className="mt-5 text-2xl">{g.title}</h2><ul className="mt-4 space-y-3">{g.apps.map((a) => <li key={a}><span className="block font-medium">{PROVIDERS[a].name}</span><span className="text-muted-foreground">{PROVIDERS[a].about}</span></li>)}</ul></section>)}</div>
        <section className="mt-4 rounded-card bg-white p-8 shadow-soft"><CodeIcon size={30} /><h2 className="mt-5 text-2xl">Your own software</h2><ul className="mt-4 grid gap-5 sm:grid-cols-2">{CODE.map(([t, x]) => <li key={t}><span className="block font-medium">{t}</span><span className="text-muted-foreground">{x}</span></li>)}</ul></section>
        <p className="mx-auto mt-10 max-w-2xl text-center text-muted-foreground">Owners and admins connect an app in the Connected apps page of their account, which also says which ones can be switched on right now. The names belong to their owners. <Link className="underline" href="/pricing">See which plans include them</Link>.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2"><Button asChild size="lg"><Link href="/signup">Create an account</Link></Button><Button asChild size="lg" variant="outline"><Link href="/contact">Ask about an app</Link></Button></div>
      </div>
    </SitePage>
  );
}
