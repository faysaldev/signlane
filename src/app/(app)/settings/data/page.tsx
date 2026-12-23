'use client';
import { closeBody, type ExportDto, type SettingsDto } from '@/shared';
import { DownloadSimpleIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { box, Confirm, Empty, LoadError, Loading, SelectField, Switch, Upgrade, useCan, useFeature } from '@/components/app/parts';
import { SettingsFrame, useSettings } from '@/components/app/settings';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { api, errorMessage, json } from '@/lib/api';
import { dateTime, fileSize, shortDate } from '@/lib/format';
import { useMe } from '@/lib/hooks';

const KEEP = [[null, 'Until someone deletes them'], [30, '30 days'], [90, '90 days'], [180, '6 months'], [365, '1 year'], [730, '2 years'], [1095, '3 years'], [1825, '5 years'], [2555, '7 years'], [3650, '10 years']] as const;
export default function DataPage() {
  const owner = useCan('transfer'), { data, error, mutate } = useSettings();
  return <SettingsFrame>{!owner ? <Empty title="Only the owner can open this" text="It covers all documents of the team." /> : error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading /> : <div className="grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-6"><Keeping data={data} save={(x) => mutate(x, { revalidate: false })} /><Exports /><Close data={data} save={(x) => mutate(x, { revalidate: false })} /></div>}</SettingsFrame>;
}
type Save = (x: SettingsDto) => Promise<unknown>;
function Keeping({ data, save }: { data: SettingsDto; save: Save }) {
  const on = useFeature('enterprise'), [ask, setAsk] = useState<number | null>(null);
  const patch = async (body: object, done: string) => { await save(await api<SettingsDto>('/admin/settings', json(body, 'PATCH'))); toast(done); };
  const quietly = (p: Promise<unknown>) => p.catch((e) => toast.error(errorMessage(e)));
  if (!on && !data.retentionDays && !data.legalHold) return <Upgrade feature="enterprise" />;
  return <section className={box}><div className="max-w-xl"><h2 className="text-xl">How long documents are kept</h2><p className="mt-1 text-sm text-muted-foreground">Counted from the day an envelope ended or was last changed. After that it is deleted with its files. Contracts that still run and anything on legal hold stay.</p></div>
    <SelectField label="Keep documents for" className="max-w-xs" value={data.retentionDays ?? ''} onChange={(e) => { const v = e.target.value ? Number(e.target.value) : null; if (v) setAsk(v); else void quietly(patch({ retentionDays: null }, 'Nothing is deleted by itself.')); }}>{KEEP.filter(([d]) => on || d === null || d === data.retentionDays).map(([d, t]) => <option key={t} value={d ?? ''}>{t}</option>)}{data.retentionDays && !KEEP.some(([d]) => d === data.retentionDays) && <option value={data.retentionDays}>{data.retentionDays} days</option>}</SelectField>
    <div className="space-y-2"><Switch checked={data.legalHold} onChange={(e) => void quietly(patch({ legalHold: e.target.checked }, e.target.checked ? 'Nothing can be deleted now.' : 'The hold on the whole team is off.'))}>Legal hold on the whole team</Switch><p className="text-sm text-muted-foreground">Nobody can delete anything while it is on, for example during a court case. You can also hold one envelope, from its menu.</p></div>
    <Confirm open={ask !== null} onClose={() => setAsk(null)} title={`Keep documents for ${KEEP.find(([d]) => d === ask)?.[1]}?`} text="Everything older is deleted for good, with its files, and this starts as soon as you confirm. It cannot be undone." yes="Use this rule" no="Not now" act={async () => patch({ retentionDays: ask }, 'The rule is saved.')} />
  </section>;
}
function Exports() {
  const { data, error, mutate } = useSWR<{ items: ExportDto[] }>('/admin/exports', api, { refreshInterval: (d) => (d?.items.some((x) => x.status === 'WAITING') ? 3000 : 0) }), [busy, setBusy] = useState(false), running = data?.items.some((x) => x.status === 'WAITING');
  return <section className={box}><div className="flex flex-wrap items-start justify-between gap-4"><div className="max-w-xl"><h2 className="text-xl">Take your data with you</h2><p className="mt-1 text-sm text-muted-foreground">One ZIP with every signed PDF, original file and list. We email you when it is ready.</p></div><Button variant="outline" disabled={busy || running} onClick={async () => { setBusy(true); try { await api('/admin/exports', json()); await mutate(); } catch (e) { toast.error(errorMessage(e)); } setBusy(false); }}>{running ? 'Making it' : 'Make an export'}</Button></div>
    {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !!data?.items.length && <ul className="space-y-2">{data.items.map((x) => { const gone = !!x.expiresAt && Date.parse(x.expiresAt) < Date.now(); return <li key={x.id} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-panel px-4 py-3 text-sm"><span className="min-w-0 flex-1 basis-40"><span className="block font-medium">{dateTime(x.createdAt)}</span><span className="text-xs text-muted-foreground">{x.sizeBytes !== null && fileSize(x.sizeBytes)}{x.expiresAt && `, ${gone ? 'deleted' : 'kept until'} ${shortDate(x.expiresAt)}`}</span></span>{x.status === 'DONE' && !gone ? <Button size="sm" variant="outline" aria-label={`Download the export of ${dateTime(x.createdAt)}`} onClick={async () => { try { window.location.assign((await api<{ url: string }>(`/admin/exports/${x.id}/file`)).url); } catch (e) { toast.error(errorMessage(e)); } }}><DownloadSimpleIcon />Download</Button> : <StatusPill status={x.status === 'FAILED' ? 'stopped' : x.status === 'WAITING' ? 'working' : 'draft'} label={x.status === 'FAILED' ? 'Failed' : x.status === 'WAITING' ? 'Working' : 'Expired'} />}</li>; })}</ul>}
  </section>;
}
function Close({ data, save }: { data: SettingsDto; save: Save }) {
  const { data: me } = useMe(), [open, setOpen] = useState(false), f = useZodForm(closeBody, async (body) => { await save(await api<SettingsDto>('/workspace/close', json(body))); setOpen(false); });
  if (!me || me.sso) return null;
  if (data.deleteAt) return <section className={box}><div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-xl">This workspace will be deleted</h2><p className="mt-1 text-sm text-muted-foreground">On {shortDate(data.deleteAt)}, with all its documents.</p></div><Button onClick={async () => { try { await save(await api<SettingsDto>('/workspace/keep', json())); toast('The workspace stays.'); } catch (e) { toast.error(errorMessage(e)); } }}>Keep it</Button></div></section>;
  return <section className={box}><div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-xl">Delete this workspace</h2><p className="mt-1 max-w-xl text-sm text-muted-foreground">Everyone in it gets an email, and you have 14 days to change your mind. Then all its documents are gone.</p></div>{!open && <Button variant="outline" onClick={() => setOpen(true)}>Delete workspace</Button>}</div>
    {open && <form onSubmit={f.onSubmit} noValidate className="max-w-sm animate-enter space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label={`Type ${me.workspace.name}`} name="confirm" autoComplete="off" error={f.errors.confirm} /><FormField label="Password" name="password" type="password" autoComplete="current-password" error={f.errors.password} /><SubmitButton busy={f.busy} variant="dark">Delete in 14 days</SubmitButton><Button type="button" variant="ghost" className="w-full" onClick={() => setOpen(false)}>Keep it</Button></form>}</section>;
}
