'use client';
import { type DomainDto, type DomainKind, domainBody, ROLES, type SettingsDto, ssoBody, type SsoDto } from '@/shared';
import { TrashIcon } from '@phosphor-icons/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { type ReactNode, Suspense, useEffect, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { box, Confirm, Empty, LoadError, Loading, SelectField, Switch, Tabs, Upgrade, useCan, useFeature } from '@/components/app/parts';
import { CopyRow, SecretOnce } from '@/components/app/secret';
import { SettingsFrame, useSettings } from '@/components/app/settings';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { api, errorMessage, json } from '@/lib/api';

export default function Page() { return <Suspense><SecurityPage /></Suspense>; }
function SecurityPage() {
  const owner = useCan('transfer'), on = useFeature('enterprise'), router = useRouter(), ok = useSearchParams().get('sso') === 'ok';
  useEffect(() => { if (ok) { toast('The test worked. You can turn single sign on on now.'); router.replace('/settings/security'); } }, [ok, router]);
  return <SettingsFrame>{!owner ? <Empty title="Only the owner can open this" text="It decides who can get into the team." /> : <div className="grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-6">{!on && <Upgrade feature="enterprise" />}<Rules on={on} /><Domains on={on} />{on && <><SingleSignOn /><Directory /></>}</div>}</SettingsFrame>;
}
const Head = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => <div className="flex flex-wrap items-start justify-between gap-4"><div className="max-w-xl"><h2 className="text-xl">{title}</h2><p className="mt-1 text-sm text-muted-foreground">{text}</p></div>{children}</div>;
function Rules({ on }: { on: boolean }) {
  const { data, mutate } = useSettings();
  if (!data || (!on && !data.requireTwoFactor)) return null;
  return <section className={box}><Head title="Two factor login for everyone" text="People without it have to set it up before they can do anything else in this team."><Switch checked={data.requireTwoFactor} onChange={async (e) => { try { await mutate(await api<SettingsDto>('/admin/settings', json({ requireTwoFactor: e.target.checked }, 'PATCH')), { revalidate: false }); toast('Saved.'); } catch (x) { toast.error(errorMessage(x)); } }}>Required</Switch></Head></section>;
}

const KINDS: Record<DomainKind, { name: string; text: string }> = { LOGIN: { name: 'Work email addresses', text: 'Lets people with this kind of address use single sign on' }, SITE: { name: 'Address of signing pages', text: 'Clients open links on your own address' }, EMAIL: { name: 'Sender of emails', text: 'Requests come from your own address' } };
function Domains({ on }: { on: boolean }) {
  const { data, error, mutate } = useSWR<{ items: DomainDto[] }>('/admin/domains', api), [adding, setAdding] = useState(false), [removing, setRemoving] = useState<DomainDto | null>(null), [busy, setBusy] = useState('');
  if (!on && !data?.items.length) return null;
  const verify = async (d: DomainDto) => { setBusy(d.id); try { await api(`/admin/domains/${d.id}/verify`, json()); await mutate(); toast(`${d.domain} is confirmed.`); } catch (e) { toast.error(errorMessage(e)); } setBusy(''); };
  return <section className={box}><Head title="Your own domains" text="Show that a domain is yours by adding records where you manage it. After that it works here.">{on && <Button variant="outline" onClick={() => setAdding(true)}>Add domain</Button>}</Head>
    {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading rows={1} /> : <ul className="space-y-3">{data.items.map((d) => <li key={d.id} className="space-y-4 rounded-2xl border bg-panel p-4"><div className="flex flex-wrap items-center gap-3"><div className="min-w-0 flex-1 basis-48"><p className="truncate font-medium">{d.domain}</p><p className="truncate text-xs text-muted-foreground">{KINDS[d.kind].name}{d.sender && `, from ${d.sender}`}</p></div><StatusPill status={d.verified ? 'signed' : 'awaiting'} label={d.verified ? 'Confirmed' : 'Waiting for records'} />{on && <Button size="sm" variant={d.verified ? 'outline' : 'default'} disabled={!!busy} onClick={() => void verify(d)}>{busy === d.id ? 'Checking' : d.verified ? 'Check again' : 'Check records'}<span className="sr-only"> of {d.domain}</span></Button>}<button aria-label={`Remove ${d.domain}`} onClick={() => setRemoving(d)} className="rounded-lg p-2 text-menu hover:bg-segment"><TrashIcon size={17} /></button></div>
      <details open={!d.verified}><summary className="cursor-pointer rounded text-sm">{d.records.length === 1 ? 'The record to add' : 'The records to add'}</summary><ul className="mt-3 space-y-4">{d.records.map((r) => <li key={r.name + r.type} className="space-y-2"><p className="text-sm font-medium">{r.type} record</p><div className="grid gap-3 md:grid-cols-2"><CopyRow label="Name" value={r.name} /><CopyRow label="Value" value={r.value} /></div></li>)}</ul></details></li>)}</ul>}
    <Dialog open={adding} onOpenChange={setAdding}><DialogContent><DialogTitle>Add domain</DialogTitle><DialogDescription>Next we show the records to add.</DialogDescription>{adding && <DomainForm done={() => { void mutate(); setAdding(false); }} />}</DialogContent></Dialog>
    <Confirm open={!!removing} onClose={() => setRemoving(null)} title={`Remove ${removing?.domain}?`} text={removing?.kind === 'LOGIN' ? 'People with this address can no longer use single sign on.' : removing?.kind === 'SITE' ? 'Links on this address stop working. New links use the address of this app.' : 'Emails come from the address of this app again.'} yes="Remove domain" act={async () => { await api(`/admin/domains/${removing!.id}`, json({}, 'DELETE')); await mutate(); }} />
  </section>;
}
function DomainForm({ done }: { done: () => void }) {
  const [kind, setKind] = useState<DomainKind>('LOGIN'), f = useZodForm(domainBody, async (body) => { await api('/admin/domains', json(body)); done(); }, () => ({ kind }));
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><SelectField label="Use it for" hint={`${KINDS[kind].text}.`} value={kind} onChange={(e) => setKind(e.target.value as DomainKind)}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</SelectField><FormField label="Domain" name="domain" autoCapitalize="none" placeholder={kind === 'SITE' ? 'sign.example.com' : 'example.com'} error={f.errors.domain} />{kind === 'EMAIL' && <FormField label="Send from" name="sender" type="email" placeholder="contracts@example.com" error={f.errors.sender} />}<SubmitButton busy={f.busy}>Add domain</SubmitButton></form>;
}

function SingleSignOn() {
  const { data, error, mutate } = useSWR<SsoDto>('/admin/sso', api, { revalidateOnFocus: false }), [editing, setEditing] = useState(false), [removing, setRemoving] = useState(false), [busy, setBusy] = useState(false);
  const save = async (v: Partial<Pick<SsoDto, 'enabled' | 'required' | 'createUsers' | 'defaultRole'>>) => { const { enabled, required, createUsers, defaultRole } = { ...data!, ...v }; try { await mutate(await api<SsoDto>('/admin/sso', json({ enabled, required, createUsers, defaultRole }, 'PATCH')), { revalidate: false }); } catch (e) { toast.error(errorMessage(e)); } };
  const test = async () => { setBusy(true); try { window.location.assign((await api<{ url: string }>('/admin/sso/test', json())).url); } catch (e) { toast.error(errorMessage(e)); setBusy(false); } };
  return <section className={box}><Head title="Single sign on" text="People log in through your identity provider, such as Okta, Microsoft Entra or Google Workspace.">{data?.type && !editing && <Button variant="outline" onClick={() => setEditing(true)}>Change</Button>}</Head>
    {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading rows={2} /> : !data.type || editing ? <SsoForm at={data} close={data.type ? () => setEditing(false) : undefined} done={async (x) => { await mutate(x, { revalidate: false }); setEditing(false); toast('Saved. Test it next.'); }} /> : <>
      <dl className="grid gap-x-6 gap-y-1 rounded-2xl bg-panel p-4 text-sm sm:grid-cols-[10rem_1fr]"><dt className="text-muted-foreground">Kind</dt><dd>{data.type === 'OIDC' ? 'OpenID Connect' : 'SAML'}</dd><dt className="text-muted-foreground">Provider</dt><dd className="break-all">{data.config.issuer ?? data.config.idpIssuer}</dd><dt className="text-muted-foreground">Test</dt><dd>{data.tested ? 'Passed' : 'Not tested yet'}</dd></dl>
      <div className="flex flex-wrap gap-2"><Button variant={data.tested ? 'outline' : 'default'} disabled={busy} onClick={() => void test()}>{busy ? 'One moment' : data.tested ? 'Test again' : 'Test it'}</Button><Button variant="outline" onClick={() => setRemoving(true)}>Remove</Button></div>
      {data.tested && <div className="space-y-4"><Switch checked={data.enabled} onChange={(e) => void save({ enabled: e.target.checked })}>Offer single sign on</Switch>{data.enabled && <Switch checked={data.required} onChange={(e) => void save({ required: e.target.checked })}>Everyone except the owner has to use it</Switch>}<Switch checked={data.createUsers} onChange={(e) => void save({ createUsers: e.target.checked })}>Add new people when they first log in</Switch>{data.createUsers && <SelectField label="New people become" className="max-w-xs" value={data.defaultRole} onChange={(e) => void save({ defaultRole: e.target.value as 'MEMBER' })}>{(['MEMBER', 'VIEWER', 'ADMIN'] as const).map((r) => <option key={r} value={r}>{ROLES[r].name}</option>)}</SelectField>}</div>}</>}
    <Confirm open={removing} onClose={() => setRemoving(false)} title="Remove single sign on?" text="People log in with their email and password again. Those who never had a password can choose one with “Forgot password”." yes="Remove" act={async () => { await api('/admin/sso', json({}, 'DELETE')); await mutate(); }} />
  </section>;
}
function SsoForm({ at, done, close }: { at: SsoDto; done: (x: SsoDto) => Promise<void>; close?: () => void }) {
  const [type, setType] = useState<'OIDC' | 'SAML'>(at.type ?? 'OIDC'), old = type === at.type ? at.config : {}, f = useZodForm(ssoBody, async (body) => done(await api('/admin/sso', json(body, 'PUT'))), () => ({ type }));
  return <form key={type} onSubmit={f.onSubmit} noValidate className="space-y-5"><Tabs label="Kind" value={type} onChange={setType} items={[{ key: 'OIDC', label: 'OpenID Connect' }, { key: 'SAML', label: 'SAML' }] as const} />
    <div className="space-y-3"><p className="text-sm text-muted-foreground">First enter this at your provider, then copy what it gives you below.</p>{type === 'OIDC' ? <CopyRow label="Redirect address" value={at.callbackUrl} /> : <div className="grid gap-3 md:grid-cols-2"><CopyRow label="Reply address (ACS)" value={at.samlCallbackUrl} /><CopyRow label="Entity id" value={at.entityId} /></div>}</div>
    <FormProblem>{f.problem?.message}</FormProblem>
    {type === 'OIDC' ? <div className="grid gap-4 md:grid-cols-2"><div className="md:col-span-2"><FormField label="Issuer address" name="issuer" type="url" placeholder="https://login.example.com" defaultValue={old.issuer} error={f.errors.issuer} /></div><FormField label="Client id" name="clientId" autoComplete="off" defaultValue={old.clientId} error={f.errors.clientId} /><FormField label="Client secret" name="clientSecret" type="password" autoComplete="off" hint={old.clientId ? 'Leave it empty to keep the one we have.' : undefined} error={f.errors.clientSecret} /></div>
      : <div className="grid gap-4 md:grid-cols-2"><FormField label="Sign in address" name="entryPoint" type="url" defaultValue={old.entryPoint} error={f.errors.entryPoint} /><FormField label="Identity provider id" name="idpIssuer" defaultValue={old.idpIssuer} error={f.errors.idpIssuer} /><div className="space-y-2 md:col-span-2"><Label htmlFor="certificate">Certificate</Label><textarea id="certificate" name="certificate" rows={5} defaultValue={old.certificate} placeholder="-----BEGIN CERTIFICATE-----" aria-invalid={!!f.errors.certificate} className="w-full rounded-lg border border-input bg-panel px-3 py-2 font-mono text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50" />{f.errors.certificate && <p className="text-sm text-destructive">{f.errors.certificate}</p>}</div></div>}
    <div className="flex flex-wrap gap-2"><Button type="submit" disabled={f.busy}>{f.busy ? 'One moment' : 'Save connection'}</Button>{close && <Button type="button" variant="ghost" onClick={close}>Keep the old one</Button>}</div></form>;
}
function Directory() {
  const { data, mutate } = useSWR<SsoDto>('/admin/sso', api, { revalidateOnFocus: false }), [token, setToken] = useState(''), [off, setOff] = useState(false);
  if (!data) return null;
  return <section className={box}><Head title="Automatic accounts (SCIM)" text="Your directory adds people here when they join and removes them when they leave. A removed person's documents go to the owner."><Button variant="outline" onClick={async () => { try { setToken((await api<{ token: string }>('/admin/scim', json())).token); await mutate(); } catch (e) { toast.error(errorMessage(e)); } }}>{data.scimOn ? 'New token' : 'Turn on'}</Button></Head><CopyRow label="Address for your directory" value={data.scimUrl} />{data.scimOn && <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><StatusPill status="signed" label="On" /><Button size="sm" variant="ghost" onClick={() => setOff(true)}>Turn off</Button></div>}
    <Dialog open={!!token} onOpenChange={(o) => !o && setToken('')}><DialogContent aria-describedby={undefined} onInteractOutside={(e) => e.preventDefault()}><DialogTitle>Token for your directory</DialogTitle><SecretOnce label="Token" value={token} text="Paste it into your directory now. We cannot show it again, and an older token stops working." done={() => setToken('')} /></DialogContent></Dialog>
    <Confirm open={off} onClose={() => setOff(false)} title="Turn off automatic accounts?" text="The token stops working. Everyone who is in the team stays." yes="Turn off" act={async () => { await api('/admin/scim', json({}, 'DELETE')); await mutate(); }} /></section>;
}
