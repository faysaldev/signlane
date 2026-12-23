'use client';
import { type ActionType, ACTIONS, actionFits, AUTOMATION_VARIABLES, automationBody, type AutomationAction, type AutomationCondition, type AutomationDto, type AutomationInput, type AutomationTestDto, type EnvelopeListDto, EVENTS, type EventType, type IntegrationDto, PROVIDERS, type RunDto, type Store, STORES } from '@/shared';
import { ArrowDownIcon, LightningIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { Confirm, Empty, LoadError, Loading, nth, SelectField, selectClass, Switch, Upgrade, useCan, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { FormField, FormProblem } from '@/components/form';
import { StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { api, errorMessage, json } from '@/lib/api';
import { dateTime, plural, timeAgo } from '@/lib/format';
import { useFolders, useMe, useTags, useTeam } from '@/lib/hooks';

const START: AutomationInput = { name: '', active: true, trigger: 'envelope.completed', conditions: [], actions: [] };
/** Complete examples, so nobody starts from an empty page. */
const IDEAS = (me: string): { title: string; text: string; start: AutomationInput }[] => [
  { title: 'Tell me when someone declines', text: 'A notification with the title and the person', start: { ...START, name: 'Tell me when someone declines', trigger: 'envelope.declined', actions: [{ type: 'notify', userId: me, text: '{{actor}} declined {{title}}' }] } },
  { title: 'Keep signed contracts', text: 'Adds every finished envelope to your contracts, with a reminder before it ends', start: { ...START, name: 'Keep signed contracts', actions: [{ type: 'contract', months: 12, renews: false, noticeDays: 30 }] } },
  { title: 'Thank everyone at the end', text: 'An email to the people on it once all of them signed', start: { ...START, name: 'Thank everyone', actions: [{ type: 'email', to: 'people', subject: 'Thank you for signing {{title}}', text: 'Everyone has signed {{title}}. We will be in touch about the next steps.' }] } },
];
export default function AutomationsPage() {
  const on = useFeature('api'), may = useCan('team'), { data: me } = useMe(), { data, error, mutate } = useSWR<{ items: AutomationDto[] }>(may ? '/automations' : null, api, { refreshInterval: 20_000 });
  const [editing, setEditing] = useState<{ id: string | null; start: AutomationInput } | null>(null), [runs, setRuns] = useState<AutomationDto | null>(null), [removing, setRemoving] = useState<AutomationDto | null>(null);
  const input = ({ name, active, trigger, conditions, actions }: AutomationDto): AutomationInput => ({ name, active, trigger, conditions, actions });
  return (
    <PageFrame title="Automations" action={on && may && <Button onClick={() => setEditing({ id: null, start: START })}>New automation</Button>}>
      {!may ? <Empty title="Only the owner and admins can open this" text="Automations work on everything the team sends." /> : <>
        {!on && <Upgrade feature="api" />}
        {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading /> : <>
          {data.items.length > 0 && <ul className="space-y-3">{data.items.map((a, i) => (
            <li key={a.id} style={nth(i)} className="stagger flex animate-enter flex-wrap items-center gap-x-5 gap-y-3 rounded-card border bg-tile p-5">
              <span aria-hidden className="flex size-10 items-center justify-center rounded-xl bg-raised shadow-soft"><LightningIcon size={20} weight={a.active ? 'fill' : 'regular'} /></span>
              <div className="min-w-0 flex-1 basis-60"><h2 className="truncate text-base font-medium">{a.name}</h2><p className="text-sm text-muted-foreground">{EVENTS[a.trigger]}, then {a.actions.map((x) => ACTIONS[x.type].toLowerCase()).join(', ')}</p><p className="text-xs text-muted-foreground">{a.runs ? `Ran ${plural(a.runs, 'time')}, last ${timeAgo(a.lastRunAt!)}` : 'Has not run yet'}{a.failed > 0 && <span className="text-destructive">, {plural(a.failed, 'problem')}</span>}</p></div>
              <Switch checked={a.active} disabled={!on} onChange={async (e) => { try { await api(`/automations/${a.id}`, json({ ...input(a), active: e.target.checked }, 'PUT')); await mutate(); } catch (x) { toast.error(errorMessage(x)); } }}><span className="sr-only">{a.name} is </span>On</Switch>
              <div className="flex gap-2"><Button size="sm" variant="outline" aria-label={`History of ${a.name}`} onClick={() => setRuns(a)}>History</Button>{on && <Button size="sm" variant="outline" aria-label={`Change ${a.name}`} onClick={() => setEditing({ id: a.id, start: input(a) })}>Change</Button>}<button aria-label={`Delete ${a.name}`} onClick={() => setRemoving(a)} className="rounded-lg p-2 text-menu hover:bg-well"><TrashIcon size={17} /></button></div>
            </li>))}</ul>}
          {on && me && data.items.length < 3 && <section className="space-y-4"><h2 className="text-2xl">{data.items.length ? 'More ideas' : 'When something happens, do the next step'}</h2><ul className="grid gap-4 md:grid-cols-3">{IDEAS(me.id).map((x, i) => <li key={x.title} className="stagger animate-enter" style={nth(i)}><button onClick={() => setEditing({ id: null, start: x.start })} className="h-full w-full rounded-card border bg-tile p-5 text-left transition-[translate,box-shadow,border-color] duration-200 ease-enter hover:-translate-y-1 hover:border-panel hover:shadow-lift"><span className="block font-medium">{x.title}</span><span className="mt-1 block text-sm text-muted-foreground">{x.text}</span></button></li>)}</ul></section>}
        </>}
      </>}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}><DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-2xl"><DialogTitle>{editing?.id ? 'Change automation' : 'New automation'}</DialogTitle><DialogDescription>It runs with your rights, on everything the team sends from now on.</DialogDescription>{editing && <Edit key={editing.id ?? 'new'} at={editing} done={async () => { await mutate(); setEditing(null); toast('Automation saved.'); }} />}</DialogContent></Dialog>
      <Dialog open={!!runs} onOpenChange={(o) => !o && setRuns(null)}><DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl"><DialogTitle>History</DialogTitle><DialogDescription>{runs?.name}</DialogDescription>{runs && <Runs id={runs.id} />}</DialogContent></Dialog>
      <Confirm open={!!removing} onClose={() => setRemoving(null)} title={`Delete ${removing?.name}?`} text="It stops right away and its history is deleted. What it already did stays." yes="Delete automation" act={async () => { await api(`/automations/${removing!.id}`, json({}, 'DELETE')); await mutate(); }} />
    </PageFrame>
  );
}
function Runs({ id }: { id: string }) {
  const { data, error, mutate } = useSWR<{ items: RunDto[] }>(`/automations/${id}/runs`, api, { refreshInterval: 5000 });
  if (error && !data) return <LoadError error={error} retry={() => void mutate()} />;
  if (!data) return <Loading rows={3} />;
  if (!data.items.length) return <p className="rounded-xl bg-tile p-8 text-center text-sm text-muted-foreground">It has not run yet.</p>;
  return <ul className="space-y-2">{data.items.map((r) => <li key={r.id} className="rounded-xl border bg-tile p-3 text-sm"><div className="flex items-center gap-3"><span className="min-w-0 flex-1 truncate font-medium">{r.subject}</span><span className="text-xs text-muted-foreground">{dateTime(r.createdAt)}</span><StatusPill status={r.status === 'DONE' ? 'signed' : r.status === 'FAILED' ? 'stopped' : 'awaiting'} label={r.status === 'DONE' ? 'Done' : r.status === 'FAILED' ? 'Problem' : 'Working'} /></div>{r.steps.length > 0 && <ul className="mt-2 space-y-1 text-xs">{r.steps.map((x, i) => <li key={i} className={x.ok ? 'text-muted-foreground' : 'text-destructive'}>{ACTIONS[x.action]}{x.note && `: ${x.note}`}</li>)}</ul>}</li>)}</ul>;
}
const area = 'w-full rounded-lg border border-input bg-panel px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50';
function Words({ label, value, set, max, error }: { label: string; value: string; set: (v: string) => void; max: number; error?: string }) {
  const id = useId();
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label><textarea id={id} rows={3} maxLength={max} value={value} aria-invalid={!!error} onChange={(e) => set(e.target.value)} className={area} />{error && <p className="text-sm text-destructive">{error}</p>}<div className="flex flex-wrap gap-1.5">{Object.entries(AUTOMATION_VARIABLES).map(([k, name]) => <button key={k} type="button" onClick={() => set(`${value}{{${k}}}`)} className="rounded-full border bg-panel px-2.5 py-1 text-xs hover:bg-segment"><span className="sr-only">Insert </span>{name}</button>)}</div></div>;
}
const Block = ({ title, remove, children }: { title: string; remove?: () => void; children: ReactNode }) => <div className="animate-enter space-y-4 rounded-2xl border bg-tile p-4"><div className="flex items-center justify-between gap-3"><h3 className="text-sm font-medium">{title}</h3>{remove && <button type="button" aria-label={`Remove: ${title}`} onClick={remove} className="rounded-lg p-1.5 text-menu hover:bg-well"><TrashIcon size={16} /></button>}</div>{children}</div>;
function Edit({ at, done }: { at: { id: string | null; start: AutomationInput }; done: () => Promise<void> }) {
  const [a, setA] = useState(at.start), [errors, setErrors] = useState<Record<string, string>>({}), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false);
  const [test, setTest] = useState<AutomationTestDto | null>(null); useEffect(() => setTest(null), [a]);
  const { data: me } = useMe(), team = useTeam().data?.members ?? [], folders = useFolders('DOCUMENT').data?.items ?? [], tags = useTags().data?.items ?? [], templates = useSWR<EnvelopeListDto>('/envelopes?view=templates&pageSize=50', api).data?.items ?? [], apps = useSWR<{ items: IntegrationDto[] }>('/integrations', api).data?.items.filter((x) => x.account !== null).map((x) => x.provider) ?? [];
  const stores = (Object.keys(STORES) as Store[]).filter((x) => apps.includes(x));
  const action = (i: number, patch: object) => setA({ ...a, actions: a.actions.map((x, n) => (n === i ? ({ ...x, ...patch } as AutomationAction) : x)) }), condition = (i: number, c: AutomationCondition) => setA({ ...a, conditions: a.conditions.map((x, n) => (n === i ? c : x)) });
  const fresh = (t: ActionType): AutomationAction => ({ notify: { type: 'notify', userId: me?.id ?? '', text: '{{title}}' }, email: { type: 'email', to: 'sender', subject: '{{title}}', text: '' }, tag: { type: 'tag', tag: '' }, folder: { type: 'folder', folderId: folders[0]?.id ?? '' }, contract: { type: 'contract', months: 12, renews: false, noticeDays: 30 }, template: { type: 'template', templateId: templates[0]?.id ?? '' }, save: { type: 'save', store: stores[0] ?? 'google', folder: '' }, slack: { type: 'slack', channel: '', text: '{{title}}: {{status}}' }, hubspot: { type: 'hubspot', text: '{{title}}: {{status}}' }, salesforce: { type: 'salesforce', text: '{{title}}: {{status}}' } } satisfies Record<ActionType, AutomationAction>)[t];
  // Only steps that can work now are offered.
  const usable = (t: ActionType) => actionFits(t, a.trigger) && (t === 'folder' ? folders.length > 0 : t === 'template' ? templates.length > 0 : t === 'save' ? stores.length > 0 : t === 'slack' || t === 'hubspot' || t === 'salesforce' ? apps.includes(t) : true);
  const offered = (Object.keys(ACTIONS) as ActionType[]).filter(usable), later = (['save', 'slack', 'hubspot', 'salesforce'] as const).filter((t) => actionFits(t, a.trigger) && !usable(t));
  const proposal = a.trigger.startsWith('proposal') || a.trigger.startsWith('payment');
  const CONDITIONS: [AutomationCondition['field'], string, AutomationCondition][] = [['title', 'The title contains', { field: 'title', value: '' }], ...(proposal ? [['value', 'The value is at least', { field: 'value', value: 0 }] as const] : [['tag', 'It has the tag', { field: 'tag', value: '' }] as const, ...(templates.length ? [['template', 'It was made from', { field: 'template', value: templates[0]!.id }] as const] : [])])].map((x) => [x[0], x[1], x[2]] as [AutomationCondition['field'], string, AutomationCondition]);
  async function check(then: (body: AutomationInput) => Promise<unknown>) {
    setErrors({}); setProblem('');
    const p = automationBody.safeParse(a);
    if (!p.success) { const e: Record<string, string> = {}; for (const i of p.error.issues) e[i.path.join('.')] ??= i.message; setErrors(e); return setProblem(e.actions ?? 'Check the marked parts.'); }
    setBusy(true);
    try { await then(p.data); } catch (e) { setProblem(errorMessage(e)); }
    setBusy(false);
  }
  return (
    <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); void check(async (body) => { await api(at.id ? `/automations/${at.id}` : '/automations', json(body, at.id ? 'PUT' : 'POST')); await done(); }); }}>
      <FormField label="Name" maxLength={80} value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} error={errors.name} />
      <Block title="When"><select aria-label="When this happens" className={selectClass} value={a.trigger} onChange={(e) => { const trigger = e.target.value as EventType, own = trigger.startsWith('envelope') === a.trigger.startsWith('envelope'); setA({ ...a, trigger, conditions: own ? a.conditions : a.conditions.filter((c) => c.field === 'title'), actions: a.actions.filter((x) => actionFits(x.type, trigger)) }); }}>{Object.entries(EVENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        {a.conditions.map((c, i) => <div key={i} className="grid animate-enter gap-2 sm:grid-cols-[13rem_1fr_auto]"><select aria-label={`Condition ${i + 1}`} className={selectClass} value={c.field} onChange={(e) => condition(i, CONDITIONS.find((x) => x[0] === e.target.value)![2])}>{CONDITIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          {c.field === 'template' ? <select aria-label={`Value of condition ${i + 1}`} className={selectClass} value={c.value} onChange={(e) => condition(i, { field: 'template', value: e.target.value })}>{templates.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select> : c.field === 'value' ? <input aria-label={`Value of condition ${i + 1}`} type="number" min={0} step="0.01" className={selectClass} value={c.value / 100} onChange={(e) => condition(i, { field: 'value', value: Math.round(Number(e.target.value) * 100) })} /> : <input aria-label={`Value of condition ${i + 1}`} list={c.field === 'tag' ? 'known-tags' : undefined} maxLength={200} className={selectClass} value={c.value} aria-invalid={!!errors[`conditions.${i}.value`]} onChange={(e) => condition(i, { field: c.field, value: e.target.value } as AutomationCondition)} />}
          <button type="button" aria-label={`Remove condition ${i + 1}`} onClick={() => setA({ ...a, conditions: a.conditions.filter((_, n) => n !== i) })} className="size-11 rounded-lg text-menu hover:bg-well"><TrashIcon size={16} className="mx-auto" /></button>{errors[`conditions.${i}.value`] && <p className="text-sm text-destructive sm:col-span-3">{errors[`conditions.${i}.value`]}</p>}</div>)}
        {a.conditions.length < 10 && <Button type="button" size="sm" variant="ghost" onClick={() => setA({ ...a, conditions: [...a.conditions, CONDITIONS[0]![2]] })}><PlusIcon />Only if</Button>}
      </Block>
      <datalist id="known-tags">{tags.map((t) => <option key={t} value={t} />)}</datalist>
      {a.actions.map((x, i) => { const err = (f: string) => errors[`actions.${i}.${f}`]; return <div key={i} className="space-y-4"><ArrowDownIcon aria-hidden className="mx-auto text-menu" /><Block title={ACTIONS[x.type]} remove={() => setA({ ...a, actions: a.actions.filter((_, n) => n !== i) })}>
        {x.type === 'notify' && <><SelectField label="Who" value={x.userId} onChange={(e) => action(i, { userId: e.target.value })}>{team.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}</SelectField><Words label="Message" max={300} value={x.text} set={(text) => action(i, { text })} error={err('text')} /></>}
        {x.type === 'email' && <><SelectField label="To" value={x.to === 'sender' || x.to === 'people' ? x.to : 'other'} onChange={(e) => action(i, { to: e.target.value === 'other' ? '' : e.target.value })}><option value="sender">Whoever sent it</option><option value="people">Everyone on it</option><option value="other">A fixed address</option></SelectField>{x.to !== 'sender' && x.to !== 'people' && <FormField label="Email" type="email" value={x.to} onChange={(e) => action(i, { to: e.target.value })} error={err('to') && 'Enter a valid email address'} />}<FormField label="Subject" maxLength={200} value={x.subject} onChange={(e) => action(i, { subject: e.target.value })} error={err('subject')} /><Words label="Text" max={3000} value={x.text} set={(text) => action(i, { text })} error={err('text')} /></>}
        {x.type === 'tag' && <FormField label="Tag" list="known-tags" maxLength={40} value={x.tag} onChange={(e) => action(i, { tag: e.target.value })} error={err('tag')} />}
        {x.type === 'folder' && <SelectField label="Folder" value={x.folderId} onChange={(e) => action(i, { folderId: e.target.value })}>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</SelectField>}
        {x.type === 'contract' && <div className="grid gap-4 sm:grid-cols-2"><FormField label="Runs for (months)" type="number" min={1} max={120} value={x.months || ''} onChange={(e) => action(i, { months: Number(e.target.value) })} error={err('months') && 'Between 1 and 120'} /><FormField label="Remind days before" type="number" min={0} max={180} value={x.noticeDays} onChange={(e) => action(i, { noticeDays: Number(e.target.value) })} error={err('noticeDays') && 'Between 0 and 180'} /><Switch checked={x.renews} onChange={(e) => action(i, { renews: e.target.checked })}>Renews by itself</Switch></div>}
        {x.type === 'template' && <SelectField label="Template" hint="It goes to the first person who signed. The template needs exactly one role to fill in." value={x.templateId} onChange={(e) => action(i, { templateId: e.target.value })}>{templates.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</SelectField>}
        {x.type === 'save' && <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Where" value={x.store} onChange={(e) => action(i, { store: e.target.value })}>{stores.map((k) => <option key={k} value={k}>{STORES[k]}</option>)}</SelectField><FormField label="Folder (optional)" maxLength={200} value={x.folder} onChange={(e) => action(i, { folder: e.target.value })} /></div>}
        {x.type === 'slack' && <FormField label="Channel" maxLength={100} placeholder="#sales" value={x.channel} onChange={(e) => action(i, { channel: e.target.value })} error={err('channel')} />}
        {(x.type === 'slack' || x.type === 'hubspot' || x.type === 'salesforce') && <Words label="Text" max={2000} value={x.text} set={(text) => action(i, { text })} error={err('text')} />}
        {(err('type') ?? err('userId') ?? err('folderId') ?? err('templateId')) && <p className="text-sm text-destructive">{err('type') ?? 'Choose one'}</p>}
      </Block></div>; })}
      {a.actions.length < 10 && <SelectField label={a.actions.length ? 'Then also' : 'Then'} value="" onChange={(e) => { if (e.target.value) setA({ ...a, actions: [...a.actions, fresh(e.target.value as ActionType)] }); }} hint={later.length ? `Connect ${later.map((t) => (t === 'save' ? 'a file store' : PROVIDERS[t].name)).join(', ')} under Connected apps for more steps.` : undefined}><option value="">Choose what happens next</option>{offered.map((t) => <option key={t} value={t}>{ACTIONS[t]}</option>)}</SelectField>}
      <FormProblem>{problem}</FormProblem>
      {test && <div role="status" className="animate-enter space-y-3 rounded-2xl border bg-tile p-4 text-sm"><p className="font-medium">{!test.subject ? 'Nothing like this has happened yet' : test.matches ? 'This is what it would do' : 'It would not start'}</p>
        <p className="text-muted-foreground">{!test.subject ? 'There is no example to try it with. It is still ready to save, and starts with the next one.' : test.matches ? `Tried with the latest one, “${test.subject}”. Nothing was sent or changed.` : `The latest one, “${test.subject}”, does not meet your conditions. If it did, these steps would follow.`}</p>
        {test.steps.length > 0 && <ol className="space-y-2">{test.steps.map((x, i) => <li key={i} className="rounded-xl bg-panel px-3 py-2"><span className="block font-medium">{ACTIONS[x.action]}</span><span className="block whitespace-pre-line break-words text-muted-foreground">{x.text}</span></li>)}</ol>}</div>}
      <div className="flex gap-2"><Button type="button" size="lg" variant="outline" disabled={busy} onClick={() => void check(async (body) => setTest(await api<AutomationTestDto>('/automations/test', json(body))))}>Try it</Button><Button type="submit" size="lg" className="flex-1" disabled={busy}>{busy ? 'One moment' : 'Save automation'}</Button></div>
    </form>
  );
}
