'use client';
import { type DocumentDetailDto, type EnvelopeDetailDto, type FieldInput, fieldName, type Language, LANGUAGES, mustAct, type RecipientInput } from '@/shared';
import useSWR from 'swr';
import { SelectField, selectClass, Switch, useFeature } from '@/components/app/parts';
import { useSettings } from '@/components/app/settings';
import { FormField } from '@/components/form';
import { pendingSaves } from '@/components/editor/use-fields';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { type DraftPerson, nameOfPerson } from './use-draft';

const DELAYS = [[0, 'Straight away'], [1, 'After 1 hour'], [4, 'After 4 hours'], [24, 'After 1 day'], [48, 'After 2 days'], [72, 'After 3 days'], [168, 'After 1 week'], [336, 'After 2 weeks'], [720, 'After 30 days']] as const;
export const WAY = { EMAIL: 'Email', SMS: 'Text message', WHATSAPP: 'WhatsApp' } as const;
/** Settings most envelopes do not need, so they start closed. */
export function PersonMore({ env, person: p, people, n, inPerson, routing, errors, change }: { errors: Record<string, string>; env: EnvelopeDetailDto; person: DraftPerson; people: DraftPerson[]; n: number; inPerson: boolean; routing: boolean; change: (v: Partial<DraftPerson>) => void }) {
  const plan = useFeature('sms'), settings = useSettings().data, able = settings?.smsAvailable, ids = !p.groupId && !p.inPerson && ((plan && !!settings?.partners.identity) || p.idCheck), acts = mustAct(p.role), reach = !p.groupId && !p.inPerson && ((plan && able) || p.delivery !== 'EMAIL' || p.smsCode), id = (s: string) => `${s}-${p.key}`;
  return (
    <div className="animate-enter space-y-5 border-t pt-4">
      {acts && !p.groupId && inPerson && <Switch checked={p.inPerson} onChange={(e) => change({ inPerson: e.target.checked, ...(e.target.checked ? { emailCode: false, smsCode: false, idCheck: false, delivery: 'EMAIL' } : {}) })}>Signs in person, on your device</Switch>}
      {acts && !p.inPerson && <Switch checked={p.emailCode} onChange={(e) => change({ emailCode: e.target.checked, ...(e.target.checked ? { smsCode: false } : {}) })}>Ask for an email code</Switch>}
      {acts && reach && <Switch checked={p.smsCode} onChange={(e) => change({ smsCode: e.target.checked, ...(e.target.checked ? { emailCode: false } : {}) })}>Ask for a code by text message</Switch>}
      {acts && ids && <Switch checked={p.idCheck} onChange={(e) => change({ idCheck: e.target.checked })}>Ask for a photo ID and a photo of their face</Switch>}
      {p.role === 'SIGNER' && <Switch checked={p.witness} onChange={(e) => change({ witness: e.target.checked })}>Needs a witness, who signs after them</Switch>}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Language of their emails and page" value={p.language} onChange={(e) => change({ language: e.target.value as Language })}>{Object.entries(LANGUAGES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</SelectField>
        {reach && <SelectField label="Send the link by" hint={p.delivery === 'EMAIL' ? undefined : 'The finished copy still comes by email.'} value={p.delivery} onChange={(e) => change({ delivery: e.target.value as DraftPerson['delivery'] })}>{Object.entries(WAY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</SelectField>}
        {reach && (p.delivery !== 'EMAIL' || p.smsCode) && <FormField label="Mobile number" type="tel" autoComplete="off" placeholder="+14155550100" value={p.phone} onChange={(e) => change({ phone: e.target.value })} error={errors[`${p.key}.phone`] ?? errors[`${p.key}.smsCode`] ?? errors[`${p.key}.delivery`]} />}
      </div>
      {routing && p.role !== 'CC' && <>
        <div className="space-y-2 sm:max-w-xs"><Label htmlFor={id('delay')}>When it is their turn</Label><select id={id('delay')} className={selectClass} value={p.delayHours} onChange={(e) => change({ delayHours: Number(e.target.value) })}>{DELAYS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}{!DELAYS.some(([v]) => v === p.delayHours) && <option value={p.delayHours}>After {p.delayHours} hours</option>}</select></div>
        <ConditionPicker env={env} person={p} people={people} n={n} change={change} />
        {env.documents.length > 1 && <fieldset className="space-y-2"><legend className="text-sm font-medium">Documents they can see</legend>{env.documents.map((d) => <label key={d.id} className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-[#5c8514]" checked={!p.hiddenDocumentIds.includes(d.id)} onChange={(e) => change({ hiddenDocumentIds: e.target.checked ? p.hiddenDocumentIds.filter((x) => x !== d.id) : [...p.hiddenDocumentIds, d.id] })} />{d.name}</label>)}</fieldset>}
      </>}
    </div>
  );
}
function ConditionPicker({ env, person: p, people, n, change }: { env: EnvelopeDetailDto; person: DraftPerson; people: DraftPerson[]; n: number; change: (v: Partial<DraftPerson>) => void }) {
  const { data } = useSWR([env.id, env.documents.map((d) => d.id).join(), 'all-fields'], () => Promise.all(env.documents.map(async (d) => { await pendingSaves.get(d.id); return api<DocumentDetailDto>(`/documents/${d.id}`); })), { revalidateOnFocus: false });
  const c = p.condition, before = new Map(people.filter((x) => x.step < p.step && x.id).map((x) => [x.id!, x]));
  const choices = (data ?? []).flatMap((d) => d.fields.filter((f) => f.recipientId && before.has(f.recipientId) && f.type !== 'DATE').map((f) => ({ d, f, who: before.get(f.recipientId!)! })));
  const now = c && choices.find((x) => x.f.id === c.fieldId), typed = now && ['TEXT', 'NUMBER', 'DROPDOWN'].includes(now.f.type);
  const set = (v: Partial<NonNullable<RecipientInput['condition']>>) => change({ condition: { ...c!, ...v } });
  const called = (f: FieldInput) => (f.type === 'RADIO' ? `${f.options.group}: ${f.label}` : f.label || fieldName(f.type));
  if (!c && !choices.length) return <p className="text-sm text-muted-foreground">To add this person only for some answers, put them in a later step and place fields for the people before them.</p>;
  return (
    <div className="space-y-2">
      <Label htmlFor={`when-${p.key}`}>Take part</Label>
      <div className="grid gap-2 sm:grid-cols-2">
        <select id={`when-${p.key}`} className={selectClass} value={c?.fieldId ?? ''} onChange={(e) => { const x = choices.find((k) => k.f.id === e.target.value); change({ condition: x ? { documentId: x.d.id, fieldId: x.f.id, op: 'filled' } : null }); }}>
          <option value="">Always</option>{c && !now && <option value={c.fieldId} disabled>{data ? 'A field that is gone or comes later' : 'Loading'}</option>}
          {choices.map((x) => <option key={x.f.id} value={x.f.id}>If {nameOfPerson(x.who)} answers “{called(x.f)}”</option>)}</select>
        {c && now && <select aria-label={`Condition of person ${n}`} className={selectClass} value={c.op} onChange={(e) => change({ condition: { documentId: c.documentId, fieldId: c.fieldId, op: e.target.value as 'filled' } })}><option value="filled">with anything</option><option value="empty">with nothing</option>{typed && <option value="equals">with exactly</option>}</select>}
        {c?.op === 'equals' && now && (now.f.type === 'DROPDOWN' ? <select aria-label={`Answer that includes person ${n}`} className={selectClass} value={c.value ?? ''} onChange={(e) => set({ value: e.target.value })}><option value="" disabled>Choose an option</option>{now.f.options.choices?.map((x) => <option key={x}>{x}</option>)}</select> : <Input aria-label={`Answer that includes person ${n}`} maxLength={200} value={c.value ?? ''} onChange={(e) => set({ value: e.target.value })} className="bg-panel" />)}
      </div>
    </div>
  );
}
