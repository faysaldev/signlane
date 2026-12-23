'use client';
import { CURRENCIES, type Currency, describeTerms, emptyVariables, FONTS, type PaymentTerms, type PriceItem, type ProposalContent, tablesOf, THEMES } from '@/shared';
import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { type ReactNode, useId, useState } from 'react';
import { SelectField, Switch } from '@/components/app/parts';
import { FormField } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useContacts, useSales } from '@/lib/hooks';
import { HundredthsInput, inputClass, WholeInput } from './inputs';
import type { ProposalDraft } from './use-proposal';

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="space-y-4 border-b border-dashed pb-6 last:border-0"><h2 className="text-base">{title}</h2>{children}</section>;
function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) { const id = useId(); return <div className="space-y-2"><Label htmlFor={id}>{label}</Label>{children(id)}{hint && <p className="text-sm text-muted-foreground">{hint}</p>}</div>; }
/** 10.00 dollars becomes 10 yen, not 1000: the number people see stays the same. */
function recount(c: ProposalContent, to: Currency): Partial<ProposalContent> {
  const by = CURRENCIES[to] - CURRENCIES[c.currency], f = (n: number) => (by < 0 ? Math.round(n / 10 ** -by) : n * 10 ** by);
  return { currency: to, blocks: by ? c.blocks.map((b) => (b.type === 'pricing' ? { ...b, items: b.items.map((i): PriceItem => ({ ...i, price: f(i.price), tiers: i.tiers.map((t) => ({ ...t, price: f(t.price) })) })) } : b)) : c.blocks };
}
const TERMS: Record<PaymentTerms['kind'], { label: string; start: PaymentTerms }> = { NONE: { label: 'No payment here', start: { kind: 'NONE' } }, FULL: { label: 'Everything on acceptance', start: { kind: 'FULL' } }, DEPOSIT: { label: 'A deposit, then the rest', start: { kind: 'DEPOSIT', share: 3000, days: 30 } }, INSTALMENTS: { label: 'Monthly instalments', start: { kind: 'INSTALMENTS', count: 3 } } };

export function Details({ d, template, variables }: { d: ProposalDraft; template: boolean; variables: Record<string, string> }) {
  const { content: c, set, errors } = d, contacts = useContacts(!template).data?.items ?? [], list = useId(), pay = c.payment, sales = useSales().data;
  const client = (p: Partial<ProposalContent['client']>) => set({ client: { ...c.client, ...p } }), recurring = tablesOf(c).some((t) => t.items.some((i) => i.every !== 'once'));
  return (
    <div className="space-y-6">
      {template ? <Part title="Sharing"><Switch checked={d.shared} onChange={(e) => d.setShared(e.target.checked)}>Everyone in the team can use this template</Switch></Part> : <Part title="Client">
        <FormField label="Name" maxLength={80} list={list} value={c.client.name} error={errors['client.name']} onChange={(e) => { const name = e.target.value, k = contacts.find((x) => x.name === name); client(k ? { name, email: k.email, company: k.company ?? '' } : { name }); }} /><datalist id={list}>{contacts.map((k) => <option key={k.id} value={k.name}>{k.email}</option>)}</datalist>
        <FormField label="Email" type="email" value={c.client.email} error={c.client.email && errors['client.email']} onChange={(e) => client({ email: e.target.value })} /><FormField label="Company (optional)" maxLength={100} value={c.client.company} onChange={(e) => client({ company: e.target.value })} />
        <Field label="Message in the email (optional)">{(id) => <textarea id={id} rows={3} maxLength={1000} value={c.message} onChange={(e) => set({ message: e.target.value })} className={cn(inputClass, 'h-auto py-2')} />}</Field>
        <Switch checked={d.shared} onChange={(e) => d.setShared(e.target.checked)}>Let the team read this</Switch></Part>}
      <Part title="Price and payment">
        <SelectField label="Currency" value={c.currency} onChange={(e) => set(recount(c, e.target.value as Currency))}>{Object.keys(CURRENCIES).map((k) => <option key={k}>{k}</option>)}</SelectField>
        <SelectField label="Payment" value={pay.kind} onChange={(e) => set({ payment: TERMS[e.target.value as PaymentTerms['kind']].start })}>{Object.entries(TERMS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</SelectField>
        {pay.kind === 'DEPOSIT' && <div className="grid grid-cols-2 gap-3"><Field label="Deposit in %">{(id) => <HundredthsInput id={id} min={100} max={9900} value={pay.share} onValue={(share) => set({ payment: { ...pay, share } })} />}</Field><Field label="Rest after days">{(id) => <WholeInput id={id} min={1} max={365} value={pay.days} onValue={(days) => set({ payment: { ...pay, days } })} />}</Field></div>}
        {pay.kind === 'INSTALMENTS' && <Field label="Number of instalments">{(id) => <WholeInput id={id} min={2} max={24} value={pay.count} onValue={(count) => set({ payment: { ...pay, count } })} />}</Field>}
        {pay.kind !== 'NONE' && <p className="text-sm text-muted-foreground">{describeTerms(pay)}{recurring && ' Monthly and yearly prices are charged on their own.'}{sales && sales.stripe !== 'READY' && ' Online payment is not set up yet, so your client sees your payment instructions.'}</p>}</Part>
      <Part title="Dates"><Field label="Open for days" hint="Counted from the day you send it.">{(id) => <WholeInput id={id} min={1} max={365} value={c.validDays} onValue={(validDays) => set({ validDays })} />}</Field>
        <Switch checked={!!c.term} onChange={(e) => set({ term: e.target.checked ? { months: 12, renews: false, noticeDays: 30 } : null })}>Becomes a contract when accepted</Switch>
        {c.term && <><div className="grid grid-cols-2 gap-3"><Field label="Length in months">{(id) => <WholeInput id={id} min={1} max={120} value={c.term!.months} onValue={(months) => set({ term: { ...c.term!, months } })} />}</Field><Field label="Remind days before">{(id) => <WholeInput id={id} max={180} value={c.term!.noticeDays} onValue={(noticeDays) => set({ term: { ...c.term!, noticeDays } })} />}</Field></div><Switch checked={c.term.renews} onChange={(e) => set({ term: { ...c.term!, renews: e.target.checked } })}>Renews by itself</Switch></>}</Part>
      <Part title="Your own variables"><Variables c={c} set={set} variables={variables} /></Part>
    </div>
  );
}
function Variables({ c, set, variables }: { c: ProposalContent; set: ProposalDraft['set']; variables: Record<string, string> }) {
  const [name, setName] = useState(''), [error, setError] = useState(''), missing = emptyVariables(c, { ...variables, ...c.variables }).filter((k) => !k.includes('.') && !(k in c.variables));
  const add = (k: string) => { const key = k.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[_0-9]+|_+$/g, '').slice(0, 40); if (!key) return setError('Start the name with a letter'); if (key in variables && !(key in c.variables)) return setError('This name is already in use'); setError(''); set({ variables: { ...c.variables, [key]: c.variables[key] ?? '' } }); setName(''); };
  return <div className="space-y-3"><p className="text-sm text-muted-foreground">Write {'{{start_date}}'} in the text and give it a value here. The client name and prices are filled in by themselves.</p>
    <ul className="space-y-3">{Object.entries(c.variables).map(([k, v]) => <li key={k} className="flex items-end gap-2"><div className="min-w-0 flex-1"><Field label={`{{${k}}}`}>{(id) => <Input id={id} maxLength={500} value={v} onChange={(e) => set({ variables: { ...c.variables, [k]: e.target.value } })} />}</Field></div><button type="button" aria-label={`Delete ${k}`} onClick={() => set({ variables: Object.fromEntries(Object.entries(c.variables).filter(([x]) => x !== k)) })} className="mb-1 rounded-lg p-2.5 text-menu hover:bg-well"><TrashIcon size={17} /></button></li>)}</ul>
    {missing.length > 0 && <div className="flex flex-wrap items-center gap-2 text-sm">Used in the text:{missing.map((k) => <Button key={k} type="button" size="xs" variant="outline" onClick={() => add(k)}><PlusIcon />{k}</Button>)}</div>}
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add(name); }}><div className="flex-1"><FormField label="New variable" value={name} maxLength={40} placeholder="Start date" error={error} onChange={(e) => setName(e.target.value)} /></div><Button type="submit" variant="outline" className="h-11 self-start mt-5.5" disabled={!name.trim()}>Add</Button></form></div>;
}
export function Design({ c, set }: { c: ProposalContent; set: ProposalDraft['set'] }) {
  const t = c.theme, same = (a: object) => JSON.stringify(a) === JSON.stringify({ accent: t.accent, font: t.font, size: t.size }), pick = (p: Partial<typeof t>) => set({ theme: { ...t, ...p } });
  const seg = <K extends string>(label: string, value: K, items: Record<K, string>, on: (k: K) => void) => <fieldset className="space-y-2"><legend className="text-sm font-medium">{label}</legend><div className="flex rounded-xl bg-segment p-1">{(Object.entries(items) as [K, string][]).map(([k, v]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => on(k)} className={cn('h-9 flex-1 rounded-lg text-sm transition-[background-color,box-shadow] duration-200', k === value ? 'bg-raised shadow-soft' : 'text-menu')}>{v}</button>)}</div></fieldset>;
  return <div className="space-y-6"><div role="group" aria-label="Themes" className="grid grid-cols-2 gap-3">{THEMES.map((x) => <button key={x.name} type="button" aria-pressed={same(x.theme)} onClick={() => set({ theme: x.theme })} className={cn('rounded-2xl border bg-raised p-3 text-left transition-[box-shadow,border-color] duration-200 hover:shadow-lift', same(x.theme) && 'border-foreground')}><span className="block text-2xl" style={{ color: x.theme.accent, fontFamily: x.theme.font === 'serif' ? 'var(--font-serif-text), serif' : undefined }}>Aa</span><span className="mt-2 block h-1.5 w-10 rounded-full" style={{ background: x.theme.accent }} /><span className="mt-2 block text-sm">{x.name}</span></button>)}</div>
    <label className="flex items-center justify-between gap-3 text-sm font-medium">Colour<span className="flex items-center gap-2 font-normal tabular-nums">{t.accent}<input type="color" value={t.accent} onChange={(e) => pick({ accent: e.target.value })} className="h-10 w-14 cursor-pointer rounded-lg border bg-panel p-1" /></span></label>
    {seg('Letters', t.font, FONTS, (font) => pick({ font }))}{seg('Text size', t.size, { compact: 'Small', normal: 'Normal', large: 'Large' }, (size) => pick({ size }))}</div>;
}
