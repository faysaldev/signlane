'use client';
import { contractBody, type ContractDto, CURRENCIES, type Currency, money } from '@/shared';
import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import Link from 'next/link';
import { type ReactNode, useDeferredValue, useState } from 'react';
import useSWR, { mutate as refresh } from 'swr';
import { bodyRow, Confirm, Empty, headRow, LoadError, Loading, nth, Pager, SelectField, Switch, Tabs, Upgrade, useCan, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, json } from '@/lib/api';
import { plural, shortDate } from '@/lib/format';
import { AskAllFiles } from './contract-ai';
import { MoneyInput, WholeInput } from './inputs';

const STATE = { active: ['signed', 'Running'], ending: ['awaiting', 'Ending soon'], ended: ['stopped', 'Ended'] } as const;
const reload = () => refresh((k) => typeof k === 'string' && k.startsWith('/contracts'));
export function ContractsScreen() {
  const on = useFeature('proposals'), send = useCan('send') && on, [view, setView] = useState<'' | keyof typeof STATE>(''), [text, setText] = useState(''), q = useDeferredValue(text.trim()), [page, setPage] = useState(1), [editing, setEditing] = useState<ContractDto | 'new' | null>(null), [removing, setRemoving] = useState<ContractDto | null>(null);
  const { data, error, mutate } = useSWR<{ items: ContractDto[]; total: number }>(`/contracts?${new URLSearchParams({ page: String(page), ...(view ? { view } : {}), ...(q ? { q } : {}) })}`, api, { keepPreviousData: true }), icon = 'rounded-lg p-2.5 text-menu hover:bg-well';
  return <PageFrame title="Contracts" action={send && <Button onClick={() => setEditing('new')}>Add contract</Button>}>
    <AskAllFiles />
    {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading /> : !data.items.length && !q && !view ? (on ? <Empty title="Never miss a renewal" text="Keep the dates of your contracts here. We remind you before each one ends. Accepted proposals and signed agreements can be added with one press.">{send && <Button onClick={() => setEditing('new')}>Add contract</Button>}</Empty> : <Upgrade feature="proposals" />) : <>
      <div className="flex flex-wrap items-center justify-between gap-4"><Tabs label="Which contracts" value={view} onChange={(v) => { setView(v); setPage(1); }} items={[{ key: '', label: 'All' }, { key: 'active', label: 'Running' }, { key: 'ending', label: 'Ending soon' }, { key: 'ended', label: 'Ended' }] as const} /><Input type="search" aria-label="Search contracts" placeholder="Search by title or client" value={text} onChange={(e) => { setText(e.target.value); setPage(1); }} className="max-w-xs" /></div>
      {!data.items.length ? <p className="rounded-card bg-tile p-10 text-center text-sm text-muted-foreground">Nothing here right now.</p> : <table className="w-full table-fixed border-separate border-spacing-0 text-sm"><thead><tr className={headRow}><th scope="col" className="rounded-l-xl pl-4">Contract</th><th scope="col" className="hidden w-56 md:table-cell">Ends</th><th scope="col" className="hidden w-36 pr-6 text-right lg:table-cell">Value</th><th scope="col" className="w-32">Status</th><th scope="col" className="w-24 rounded-r-xl"><span className="sr-only">Actions</span></th></tr></thead><tbody>{data.items.map((c, i) => { const from = c.proposalId ? `/proposals/${c.proposalId}` : c.envelopeId ? `/envelopes/${c.envelopeId}` : null; return <tr key={c.id} style={nth(i)} className={bodyRow}><td className="pl-4 pr-3">{from ? <Link href={from} className="block truncate rounded font-medium hover:underline">{c.title}</Link> : <span className="block truncate font-medium">{c.title}</span>}<span className="block truncate text-xs text-muted-foreground">{[c.party, c.endsOn && <span key="e" className="md:hidden"> until {shortDate(c.endsOn)}</span>]}</span></td><td className="hidden pr-3 md:table-cell">{c.endsOn ? <>{shortDate(c.endsOn)}<span className="block truncate text-xs text-muted-foreground">{c.renewMonths ? `Renews for ${plural(c.renewMonths, 'month')}` : c.noticeOn && c.state !== 'ended' ? `Reminder ${shortDate(c.noticeOn)}` : 'Does not renew'}</span></> : 'No end date'}</td><td className="hidden pr-6 text-right tabular-nums lg:table-cell">{c.value !== null && money(c.value, c.currency)}</td><td><StatusPill status={STATE[c.state][0]} label={STATE[c.state][1]} className="border-border bg-panel" /></td><td>{c.mine && send && <div className="flex justify-end"><button className={icon} aria-label={`Change ${c.title}`} onClick={() => setEditing(c)}><PencilSimpleIcon size={17} /></button><button className={icon} aria-label={`Delete ${c.title}`} onClick={() => setRemoving(c)}><TrashIcon size={17} /></button></div>}</td></tr>; })}</tbody></table>}
      <Pager page={page} total={data.total} size={20} onPage={setPage} /></>}
    <ContractDialog at={editing} close={() => setEditing(null)} />
    <Confirm open={!!removing} onClose={() => setRemoving(null)} title={`Delete ${removing?.title}?`} text="Only the entry and its reminders are deleted. Signed files stay." yes="Delete contract" act={async () => { await api(`/contracts/${removing!.id}`, json({}, 'DELETE')); await reload(); }} />
  </PageFrame>;
}
export type ContractStart = { title: string; party: string; envelopeId: string | null; startsOn?: string; endsOn?: string; renewMonths?: number | null; noticeDays?: number; value?: number | null; currency?: Currency };
type Start = ContractStart;
export function ContractDialog({ at, close, done }: { at: ContractDto | Start | 'new' | null; close: () => void; done?: () => void }) {
  return <Dialog open={!!at} onOpenChange={(o) => !o && close()}><DialogContent className="max-h-[94dvh] overflow-y-auto"><DialogTitle>{at && at !== 'new' && 'id' in at ? 'Change contract' : 'Add contract'}</DialogTitle><DialogDescription>We remind you before the last day.</DialogDescription>{at && <ContractForm at={at} done={async () => { await reload(); close(); done?.(); }} />}</DialogContent></Dialog>;
}
const F = ({ label, children }: { label: string; children: ReactNode }) => <div className="space-y-2"><Label>{label}</Label>{children}</div>;
function ContractForm({ at, done }: { at: ContractDto | Start | 'new'; done: () => Promise<void> }) {
  const old = at !== 'new' && 'id' in at ? at : null, first = at === 'new' ? null : at, today = new Date().toISOString().slice(0, 10);
  const [ends, setEnds] = useState(first?.endsOn ?? ''), [renew, setRenew] = useState<number | null>(first?.renewMonths ?? null), [notice, setNotice] = useState(first?.noticeDays ?? 30), [value, setValue] = useState<number | null>(first?.value ?? null), [cur, setCur] = useState<Currency>(first?.currency ?? 'USD');
  const f = useZodForm(contractBody, async (contract) => { await (old ? api(`/contracts/${old.id}`, json(contract, 'PUT')) : api('/contracts', json({ envelopeId: first && 'envelopeId' in first ? first.envelopeId : null, contract }))); await done(); }, () => ({ endsOn: ends || null, renewMonths: ends ? renew : null, noticeDays: notice, value, currency: cur }));
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Title" name="title" maxLength={200} defaultValue={first?.title} autoFocus={!first} error={f.errors.title} /><FormField label="With" name="party" maxLength={120} defaultValue={first?.party} error={f.errors.party} />
    <div className="grid gap-4 sm:grid-cols-2"><FormField label="First day" name="startsOn" type="date" defaultValue={first?.startsOn ?? today} error={f.errors.startsOn} /><FormField label="Last day (optional)" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} error={f.errors.endsOn} /></div>
    {ends && <><Switch checked={renew !== null} onChange={(e) => setRenew(e.target.checked ? 12 : null)}>Renews by itself</Switch><div className={cn('grid gap-4', renew !== null && 'grid-cols-2')}>{renew !== null && <F label="For months"><WholeInput aria-label="For months" min={1} max={120} value={renew} onValue={setRenew} /></F>}<F label="Remind days before"><WholeInput aria-label="Remind days before" max={365} value={notice} onValue={setNotice} /></F></div></>}
    <div className="grid grid-cols-[1fr_7rem] gap-4"><F label="Value (optional)"><MoneyInput aria-label="Value" className="h-11" currency={cur} value={value} onValue={setValue} /></F><SelectField label="Currency" value={cur} onChange={(e) => setCur(e.target.value as Currency)}>{Object.keys(CURRENCIES).map((c) => <option key={c}>{c}</option>)}</SelectField></div>
    <FormField label="Notes (optional)" name="notes" maxLength={2000} defaultValue={old?.notes} error={f.errors.notes} /><SubmitButton busy={f.busy}>Save contract</SubmitButton></form>;
}
