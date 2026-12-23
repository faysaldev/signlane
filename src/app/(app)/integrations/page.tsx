'use client';
import { type IntegrationDto, type Provider, PROVIDERS } from '@/shared';
import { CloudIcon, DropboxLogoIcon, GoogleDriveLogoIcon, type Icon, InvoiceIcon, LifebuoyIcon, ReceiptIcon, SlackLogoIcon, UserListIcon } from '@phosphor-icons/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { Confirm, Empty, LoadError, Loading, nth, Upgrade, useCan, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { api, errorMessage, json } from '@/lib/api';

const ICON: Record<Provider, Icon> = { google: GoogleDriveLogoIcon, dropbox: DropboxLogoIcon, onedrive: CloudIcon, slack: SlackLogoIcon, hubspot: LifebuoyIcon, salesforce: UserListIcon, quickbooks: ReceiptIcon, xero: InvoiceIcon };
export default function Page() { return <Suspense><IntegrationsPage /></Suspense>; }
function IntegrationsPage() {
  const on = useFeature('api'), may = useCan('team'), router = useRouter(), q = useSearchParams(), { data, error, mutate } = useSWR<{ items: IntegrationDto[] }>(may ? '/integrations' : null, api);
  const [busy, setBusy] = useState(''), [removing, setRemoving] = useState<Provider | null>(null), done = q.get('connected') as Provider | null, problem = q.get('problem');
  useEffect(() => {
    if (!done && !problem) return;
    if (done && Object.hasOwn(PROVIDERS, done)) toast(`${PROVIDERS[done].name} is connected.`);
    if (problem) toast.error(problem === 'expired' ? 'That took too long. Try to connect again.' : 'The app was not connected. Try again, and allow access when it asks.');
    router.replace('/integrations');
  }, [done, problem, router]);
  const connect = async (p: Provider) => { setBusy(p); try { window.location.assign((await api<{ url: string }>(`/integrations/${p}/connect`, json())).url); } catch (e) { toast.error(errorMessage(e)); setBusy(''); } };
  return (
    <PageFrame title="Connected apps">
      {!may ? <Empty title="Only the owner and admins can open this" text="Connected apps work for the whole team." /> : <>
        {!on && <Upgrade feature="api" />}
        {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading /> : <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.items.map((x, i) => { const p = PROVIDERS[x.provider], I = ICON[x.provider], linked = x.account !== null; return (
          <li key={x.provider} style={nth(i)} className="stagger flex animate-enter flex-col gap-4 rounded-card border bg-tile p-5"><div className="flex items-start gap-3"><span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-raised shadow-soft"><I size={24} /></span><div className="min-w-0"><h2 className="text-base font-medium">{p.name}</h2><p className="text-sm text-muted-foreground">{p.about}</p></div></div>
            <div className="mt-auto flex min-h-9 flex-wrap items-center justify-between gap-3">{linked ? <><p className="min-w-0 flex-1 text-xs text-muted-foreground"><span className="block truncate font-medium text-foreground">{x.account || 'Connected'}</span>{x.error ? <span className="text-destructive">{x.error}</span> : x.connectedBy && `Connected by ${x.connectedBy}`}</p>{x.error && on && <Button size="sm" disabled={!!busy} onClick={() => void connect(x.provider)}>Connect again</Button>}<Button size="sm" variant="outline" aria-label={`Disconnect ${p.name}`} onClick={() => setRemoving(x.provider)}>Disconnect</Button></>
              : x.available ? on && <Button size="sm" variant="outline" disabled={!!busy} aria-label={`Connect ${p.name}`} onClick={() => void connect(x.provider)}>{busy === x.provider ? 'One moment' : 'Connect'}</Button> : <p className="text-xs text-muted-foreground">Not set up on this server yet. Whoever runs it adds the keys.</p>}</div></li>); })}</ul>}
        {on && <p className="max-w-2xl text-sm text-muted-foreground">Use another tool? Zapier, Make and thousands of apps behind them connect with an API key and webhooks, under Developers.</p>}</>}
      <Confirm open={!!removing} onClose={() => setRemoving(null)} title={`Disconnect ${removing ? PROVIDERS[removing].name : ''}?`} text="We forget the access we were given. Automations that use it stop working." yes="Disconnect" act={async () => { await api(`/integrations/${removing}`, json({}, 'DELETE')); await mutate(); }} />
    </PageFrame>
  );
}
