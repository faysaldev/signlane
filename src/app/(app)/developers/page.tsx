'use client';
import { type ApiKeyDto, apiKeyBody, type DeliveryDto, EVENTS, type EventType, originValue, type Scope, SCOPES, type SettingsDto, type WebhookDto, webhookBody } from '@/shared';
import { ArrowsClockwiseIcon, ArrowSquareOutIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { box, Confirm, Empty, LoadError, Loading, nth, Pager, SelectField, Switch, Upgrade, useCan, useFeature } from '@/components/app/parts';
import { CopyRow, SecretOnce } from '@/components/app/secret';
import { PageFrame } from '@/components/app/shell';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, errorMessage, json } from '@/lib/api';
import { dateTime, plural, shortDate, timeAgo } from '@/lib/format';

const row = 'stagger flex animate-enter flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border bg-tile px-4 py-3 text-sm';
const SENDING: Scope[] = ['documents:read', 'documents:write', 'envelopes:read', 'envelopes:write', 'envelopes:send', 'templates:read'];
type Ask = 'key' | 'hook' | { secret: string; label: string; text: string } | { log: WebhookDto } | { revoke: ApiKeyDto } | { remove: WebhookDto } | null;
export default function DevelopersPage() {
  const on = useFeature('api'), may = useCan('team'), [ask, setAsk] = useState<Ask>(null);
  const keys = useSWR<{ items: ApiKeyDto[] }>(may ? '/developers/keys' : null, api), hooks = useSWR<{ items: WebhookDto[] }>(may ? '/developers/webhooks' : null, api, { refreshInterval: 20_000 });
  const close = () => setAsk(null), site = typeof window === 'undefined' ? '' : window.location.origin;
  if (!may) return <PageFrame title="Developers"><Empty title="Only the owner and admins can open this" text="Ask one of them if you need an API key." /></PageFrame>;
  return (
    <PageFrame title="Developers">
      {!on && <Upgrade feature="api" />}
      {on && <section className={box}>
        <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-xl">Connect your own software</h2><p className="mt-1 max-w-xl text-sm text-muted-foreground">Upload files, send envelopes and fetch signed PDFs from your code. A test key does everything without sending email or using your plan.</p></div><Button asChild variant="outline"><a href="/api/v1/openapi.json" target="_blank" rel="noreferrer">API description<ArrowSquareOutIcon /></a></Button></div>
        <div className="grid gap-4 lg:grid-cols-2"><CopyRow label="API address" value={`${site}/api/v1`} /><CopyRow label="Address for AI assistants (MCP)" value={`${site}/api/mcp`} /></div>
        <p className="text-sm text-muted-foreground">Send the key as <code className="font-mono text-xs">Authorization: Bearer</code> with every request. Zapier, Make and similar tools work with the same key and with the webhooks below.</p>
      </section>}
      <section className="space-y-4"><div className="flex items-center justify-between gap-4"><h2 className="text-2xl">API keys</h2>{on && <Button onClick={() => setAsk('key')}><PlusIcon />New key</Button>}</div>
        {keys.error && !keys.data ? <LoadError error={keys.error} retry={() => void keys.mutate()} /> : !keys.data ? <Loading rows={2} /> : !keys.data.items.length ? <p className="rounded-card bg-tile p-8 text-center text-sm text-muted-foreground">No keys yet.</p>
          : <ul className="space-y-2">{keys.data.items.map((k, i) => <li key={k.id} className={row} style={nth(i)}><div className="min-w-0 flex-1 basis-56"><p className="flex items-center gap-2 font-medium"><span className="truncate">{k.name}</span>{k.test && <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs text-warn">Test</span>}</p><p className="truncate font-mono text-xs text-muted-foreground">{k.prefix}…</p></div><p className="text-xs text-muted-foreground sm:text-right"><span className="block">{plural(k.scopes.length, 'permission')}, made by {k.by}</span><span className="block">{k.lastUsedAt ? `Used ${timeAgo(k.lastUsedAt)}` : 'Not used yet'}{k.expiresAt && `, ends ${shortDate(k.expiresAt)}`}</span></p><Button size="sm" variant="outline" aria-label={`Revoke ${k.name}`} onClick={() => setAsk({ revoke: k })}>Revoke</Button></li>)}</ul>}
      </section>
      <section className="space-y-4"><div className="flex items-center justify-between gap-4"><div><h2 className="text-2xl">Webhooks</h2><p className="mt-1 text-sm text-muted-foreground">We call your address when something happens. Each message is signed, and we try again for almost three days when your side does not answer.</p></div>{on && <Button onClick={() => setAsk('hook')} className="shrink-0"><PlusIcon />New webhook</Button>}</div>
        {hooks.error && !hooks.data ? <LoadError error={hooks.error} retry={() => void hooks.mutate()} /> : !hooks.data ? <Loading rows={2} /> : !hooks.data.items.length ? <p className="rounded-card bg-tile p-8 text-center text-sm text-muted-foreground">No webhooks yet.</p>
          : <ul className="space-y-2">{hooks.data.items.map((w, i) => <li key={w.id} className={row} style={nth(i)}><div className="min-w-0 flex-1 basis-56"><p className="break-all font-medium">{w.url}</p><p className="text-xs text-muted-foreground">{plural(w.events.length, 'event')}{w.test && ', test envelopes only'}{w.failingSince && <span className="text-destructive">, failing since {dateTime(w.failingSince)}</span>}</p></div>
            <Switch checked={w.active} onChange={async (e) => { try { await api(`/developers/webhooks/${w.id}`, json({ active: e.target.checked }, 'PATCH')); await hooks.mutate(); } catch (x) { toast.error(errorMessage(x)); } }}><span className="sr-only">{w.url} is </span>On</Switch>
            <Button size="sm" variant="outline" aria-label={`Deliveries to ${w.url}`} onClick={() => setAsk({ log: w })}>Deliveries</Button><button aria-label={`Remove ${w.url}`} onClick={() => setAsk({ remove: w })} className="rounded-lg p-2 text-menu hover:bg-well"><TrashIcon size={17} /></button></li>)}</ul>}
      </section>
      <Origins on={on} />
      <Dialog open={!!ask && !(typeof ask === 'object' && ('revoke' in ask || 'remove' in ask))} onOpenChange={(o) => !o && close()}><DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl" onInteractOutside={(e) => { if (ask && typeof ask === 'object' && 'secret' in ask) e.preventDefault(); }}>
        {ask === 'key' && <><DialogTitle>New API key</DialogTitle><DialogDescription>Give it only the permissions it needs.</DialogDescription><KeyForm done={(k) => { void keys.mutate(); setAsk({ secret: k.key, label: 'API key', text: 'Copy the key now and keep it somewhere safe. We only store a fingerprint of it, so we cannot show it again.' }); }} /></>}
        {ask === 'hook' && <><DialogTitle>New webhook</DialogTitle><DialogDescription>Use an https address that anyone on the internet can reach.</DialogDescription><HookForm done={(w) => { void hooks.mutate(); setAsk({ secret: w.secret, label: 'Signing secret', text: 'Use this secret to check that a message really comes from us. We cannot show it again.' }); }} /></>}
        {ask && typeof ask === 'object' && 'secret' in ask && <><DialogTitle>{ask.label}</DialogTitle><SecretOnce label={ask.label} value={ask.secret} text={ask.text} done={close} /></>}
        {ask && typeof ask === 'object' && 'log' in ask && <><DialogTitle>Deliveries</DialogTitle><DialogDescription className="break-all">{ask.log.url}</DialogDescription><Deliveries hook={ask.log} /></>}
      </DialogContent></Dialog>
      <Confirm open={!!ask && typeof ask === 'object' && 'revoke' in ask} onClose={close} title={`Revoke ${ask && typeof ask === 'object' && 'revoke' in ask ? ask.revoke.name : ''}?`} text="Software that uses this key stops working right away. This cannot be undone." yes="Revoke key" act={async () => { await api(`/developers/keys/${(ask as { revoke: ApiKeyDto }).revoke.id}`, json({}, 'DELETE')); await keys.mutate(); toast('Key revoked.'); }} />
      <Confirm open={!!ask && typeof ask === 'object' && 'remove' in ask} onClose={close} title="Remove this webhook?" text="We stop sending to it, and its delivery log is deleted." yes="Remove webhook" act={async () => { await api(`/developers/webhooks/${(ask as { remove: WebhookDto }).remove.id}`, json({}, 'DELETE')); await hooks.mutate(); }} />
    </PageFrame>
  );
}
const check = 'mt-0.5 size-4 shrink-0 accent-[#5c8514]';
function Checks<T extends string>({ legend, all, value, set, error }: { legend: string; all: Record<T, string>; value: T[]; set: (v: T[]) => void; error?: string }) {
  return <fieldset className="space-y-2"><legend className="mb-1 text-sm font-medium">{legend}</legend><div className="grid gap-2.5 sm:grid-cols-2">{(Object.entries(all) as [T, string][]).map(([k, text]) => <label key={k} className="flex gap-2.5 text-sm"><input type="checkbox" className={check} checked={value.includes(k)} onChange={(e) => set(e.target.checked ? [...value, k] : value.filter((x) => x !== k))} />{text}</label>)}</div>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</fieldset>;
}
function KeyForm({ done }: { done: (k: ApiKeyDto & { key: string }) => void }) {
  const [scopes, setScopes] = useState<Scope[]>(SENDING), [test, setTest] = useState(true), [days, setDays] = useState(0);
  const f = useZodForm(apiKeyBody, async (body) => done(await api('/developers/keys', json(body))), () => ({ scopes, test, days: days || null }));
  return <form onSubmit={f.onSubmit} noValidate className="space-y-5"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Name" name="name" maxLength={60} autoFocus placeholder="For example: Our website" error={f.errors.name} /><Checks legend="It may" all={SCOPES} value={scopes} set={setScopes} error={f.errors.scopes} /><SelectField label="Works until" value={days} onChange={(e) => setDays(Number(e.target.value))}>{[[0, 'Revoked by hand'], [30, '30 days from now'], [90, '90 days from now'], [365, 'One year from now']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</SelectField><Switch checked={test} onChange={(e) => setTest(e.target.checked)}>Test key. Nothing is emailed or legally binding</Switch><SubmitButton busy={f.busy}>Make key</SubmitButton></form>;
}
function HookForm({ done }: { done: (w: WebhookDto & { secret: string }) => void }) {
  const [events, setEvents] = useState<EventType[]>(['envelope.completed']), [test, setTest] = useState(false);
  const f = useZodForm(webhookBody, async (body) => done(await api('/developers/webhooks', json(body))), () => ({ events, test }));
  return <form onSubmit={f.onSubmit} noValidate className="space-y-5"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Address" name="url" type="url" autoFocus placeholder="https://example.com/hooks/esign" error={f.errors.url} /><Checks legend="Tell us when" all={EVENTS} value={events} set={setEvents} error={f.errors.events} /><Switch checked={test} onChange={(e) => setTest(e.target.checked)}>Only for envelopes made with a test key</Switch><Message type={events[0] ?? 'envelope.completed'} test={test} /><SubmitButton busy={f.busy}>Add webhook</SubmitButton></form>;
}
/** What arrives at the address, so someone can write the other side before the first real message. */
function Message({ type, test }: { type: EventType; test: boolean }) {
  const proposal = !type.startsWith('envelope'), end = type.split('.')[1]!, status = { completed: 'COMPLETED', declined: 'DECLINED', cancelled: 'VOIDED', expired: 'EXPIRED', accepted: 'ACCEPTED', received: 'ACCEPTED' }[end] ?? 'SENT', body = { id: '5f0c…', type, createdAt: '2026-12-23T10:15:00.000Z', test, data: { object: proposal ? 'proposal' : 'envelope', id: '8a41…', title: proposal ? 'A new website' : 'Lease for 12 Harbour Road', status, sender: { name: 'Ana Ruiz', email: 'ana@example.com' }, people: [{ id: 'c07d…', name: 'Noah Berg', email: 'noah@example.com', role: 'SIGNER', status: status === 'COMPLETED' ? 'COMPLETED' : 'SENT', completedAt: status === 'COMPLETED' ? '2026-12-23T10:14:58.000Z' : null }], actor: 'Noah Berg', detail: null, ...(proposal ? { value: 553000, currency: 'USD' } : {}) } };
  return <details className="min-w-0 rounded-xl border bg-tile"><summary className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-medium">What a message looks like</summary><div className="space-y-3 border-t p-3 text-xs">
    <p className="text-muted-foreground">We send a POST request with JSON. Answer with any status from 200 to 299 within a few seconds. Some fields are left out of this example.</p>
    <pre tabIndex={0} aria-label="Example message" className="max-h-64 overflow-auto rounded-lg bg-panel p-2 font-mono">{`webhook-id: 5f0c…\nwebhook-signature: t=1766484900,v1=9b2e…\n\n${JSON.stringify(body, null, 2)}`}</pre>
    <p className="text-muted-foreground">To check that it came from us, make an HMAC SHA256 of <code className="font-mono">t</code>, a full stop and the untouched body, with your signing secret. It has to be the same as <code className="font-mono">v1</code>.</p></div></details>;
}
const pretty = (t: string) => { try { return JSON.stringify(JSON.parse(t), null, 2); } catch { return t; } };
function Deliveries({ hook }: { hook: WebhookDto }) {
  const [page, setPage] = useState(1), { data, error, mutate } = useSWR<{ items: DeliveryDto[]; total: number }>(`/developers/webhooks/${hook.id}/deliveries?page=${page}`, api, { keepPreviousData: true, refreshInterval: 4000 });
  if (error && !data) return <LoadError error={error} retry={() => void mutate()} />;
  if (!data) return <Loading rows={3} />;
  if (!data.items.length) return <p className="rounded-xl bg-tile p-8 text-center text-sm text-muted-foreground">Nothing was sent to this address yet.</p>;
  return <div className="min-w-0 space-y-3"><ul className="space-y-2">{data.items.map((d) => <li key={d.id}><details className="rounded-xl border bg-tile"><summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2.5 text-sm"><span className="min-w-0 flex-1 truncate font-mono text-xs">{d.type}</span><span className="text-xs text-muted-foreground">{dateTime(d.createdAt)}</span><StatusPill status={d.status === 'SENT' ? 'signed' : d.status === 'FAILED' ? 'stopped' : 'awaiting'} label={d.status === 'SENT' ? 'Arrived' : d.status === 'FAILED' ? 'Gave up' : 'Waiting'} /></summary>
    <div className="space-y-3 border-t p-3 text-xs"><p className="text-muted-foreground">{plural(d.attempts, 'attempt')}{d.responseCode ? `, answer ${d.responseCode}` : ''}{d.nextAt && d.status === 'WAITING' && `, next one ${dateTime(d.nextAt)}`}</p>{d.response && <p className="break-words rounded-lg bg-panel p-2 font-mono">{d.response}</p>}<pre tabIndex={0} aria-label="What we sent" className="max-h-56 overflow-auto rounded-lg bg-panel p-2 font-mono">{pretty(d.body)}</pre><Button size="sm" variant="outline" onClick={async () => { try { await api(`/developers/deliveries/${d.id}/replay`, json()); await mutate(); toast('Sent again.'); } catch (e) { toast.error(errorMessage(e)); } }}><ArrowsClockwiseIcon />Send again</Button></div></details></li>)}</ul><Pager page={page} total={data.total} size={20} onPage={setPage} /></div>;
}
function Origins({ on }: { on: boolean }) {
  const { data, mutate } = useSWR<SettingsDto>('/admin/settings', api), [text, setText] = useState(''), [problem, setProblem] = useState(''), list = data?.embedOrigins ?? [];
  const save = async (embedOrigins: string[]) => { try { await mutate(await api<SettingsDto>('/admin/settings', json({ embedOrigins }, 'PATCH')), { revalidate: false }); return true; } catch (e) { setProblem(errorMessage(e)); return false; } };
  if (!on && !list.length) return null;
  return <section className={box}><div><h2 className="text-xl">Sites that may show signing pages</h2><p className="mt-1 max-w-xl text-sm text-muted-foreground">Ask the API for a signing address and put it in a frame on your own site. Browsers refuse the page on any site that is not listed here.</p></div>
    {list.length > 0 && <ul className="space-y-2">{list.map((o) => <li key={o} className="flex items-center justify-between gap-3 rounded-xl border bg-panel py-1.5 pl-3 pr-1.5 text-sm"><span className="min-w-0 truncate">{o}</span><button aria-label={`Remove ${o}`} onClick={() => void save(list.filter((x) => x !== o))} className="rounded-lg p-2 text-menu hover:bg-segment"><TrashIcon size={16} /></button></li>)}</ul>}
    {on && <form noValidate className="flex flex-wrap items-start gap-3" onSubmit={async (e) => { e.preventDefault(); setProblem(''); const p = originValue.safeParse(text); if (!p.success) return setProblem(p.error.issues[0]!.message); if (list.includes(p.data) || (await save([...list, p.data]))) setText(''); }}><div className="w-full sm:w-80"><Input aria-label="Address of your site" placeholder="https://app.example.com" value={text} aria-invalid={!!problem} aria-describedby={problem ? 'origin-note' : undefined} onChange={(e) => setText(e.target.value)} className="bg-panel" />{problem && <p id="origin-note" role="alert" className="mt-1.5 text-sm text-destructive">{problem}</p>}</div><Button type="submit" variant="outline" className="h-11">Allow site</Button></form>}
  </section>;
}
