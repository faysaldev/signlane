'use client';
import { type AiSearch, reviewRuleBody, type ReviewRuleDto, type SuggestionDto } from '@/shared';
import { MagnifyingGlassIcon, PencilSimpleIcon, ScalesIcon, TrashIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { useAi } from '@/components/app/ai';
import { useCan } from '@/components/app/parts';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, errorMessage, json } from '@/lib/api';
import { plural } from '@/lib/format';

/** One question for every file this person may open. */
export function AskAllFiles() {
  const on = useAi(), [text, setText] = useState(''), [busy, setBusy] = useState(false), { data, mutate } = useSWR<{ items: SuggestionDto<'search'>[] }>(on ? '/ai/search' : null, api, { refreshInterval: (d) => (d?.items.some((x) => x.status === 'WORKING') ? 1500 : 0) });
  const [older, setOlder] = useState(false);
  if (!on) return null;
  const shown = older ? data?.items : data?.items.slice(0, 1);
  return <section aria-label="Ask all your files" className="space-y-4 rounded-card bg-tile p-5">
    <div className="flex items-start justify-between gap-4"><div><h2 className="text-xl">Ask all your files</h2><p className="mt-1 text-sm text-muted-foreground">One question for every file you may open. The answer shows which file and page it comes from.</p></div><RulesButton /></div>
    <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await api('/ai/search', json({ question: text.trim() })); setText(''); setOlder(false); await mutate(); } catch (x) { toast.error(errorMessage(x)); } setBusy(false); }}>
      <Input aria-label="Question for all your files" placeholder="For example: Which leases can we end with less than 60 days of notice?" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} className="h-11 flex-1 bg-panel" /><Button className="h-11" disabled={busy || text.trim().length < 3}><MagnifyingGlassIcon /><span className="max-sm:sr-only">Ask</span></Button></form>
    <div aria-live="polite" className="space-y-3">{shown?.map((x) => <Found key={x.id} x={x} />)}</div>
    {(data?.items.length ?? 0) > 1 && <Button variant="ghost" size="sm" onClick={() => setOlder(!older)}>{older ? 'Show less' : 'Earlier questions'}</Button>}
  </section>;
}
function Found({ x }: { x: SuggestionDto<'search'> }) {
  const r = x.result as AiSearch | null;
  return <article className="animate-enter rounded-2xl border bg-panel p-4 text-sm"><h3 className="text-sm font-medium">{x.question}</h3>
    {x.status === 'WORKING' ? <p className="mt-2 text-muted-foreground">Reading your files. This can take a minute.</p> : !r ? <p className="mt-2 text-destructive">{x.error ?? 'That did not work.'}</p> : !r.answered ? <p className="mt-2">We found no answer in the files that looked closest. Try other words.</p>
      : <><p className="mt-2 whitespace-pre-line leading-6">{r.answer}</p><ul className="mt-3 space-y-2">{r.passages.map((p, i) => <li key={i} className="text-xs text-muted-foreground"><Link href={p.envelopeId ? `/envelopes/${p.envelopeId}` : `/documents/${p.documentId}`} className="rounded font-medium text-foreground underline underline-offset-4">{p.name}</Link>, page {p.page}: “{p.quote}”</li>)}</ul><p className="mt-3 text-xs text-muted-foreground">From parts of {plural(r.files, 'file')} that looked closest. AI makes mistakes, so check the pages.</p></>}
  </article>;
}
const STARTERS: Omit<ReviewRuleDto, 'id'>[] = [
  { title: 'Payment time', rule: 'We pay invoices within 30 days, not sooner.', wording: '' },
  { title: 'Renewal', rule: 'The contract does not renew by itself for more than 12 months, and we can stop it with 30 days of notice.', wording: '' },
  { title: 'Liability', rule: 'What we can owe the other side in total is limited, for example to what we paid in the last 12 months.', wording: '' },
  { title: 'Changes', rule: 'The other side cannot change prices or terms on their own.', wording: '' },
];
/** What the team accepts in a contract. Admins write it down once, and the AI compares contracts with it. */
export function RulesButton() {
  const on = useAi(), may = useCan('team'), [open, setOpen] = useState(false), [editing, setEditing] = useState<ReviewRuleDto | 'new' | null>(null), { data, mutate } = useSWR<{ items: ReviewRuleDto[] }>(on && open ? '/review-rules' : null, api), icon = 'rounded-lg p-2 text-menu hover:bg-well';
  if (!on) return null;
  return <><Button variant="outline" onClick={() => setOpen(true)}><ScalesIcon />Our rules</Button><Dialog open={open} onOpenChange={(o) => { setOpen(o); setEditing(null); }}><DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl"><DialogTitle>Our rules</DialogTitle><DialogDescription>What your team accepts in a contract. Open a document, choose Ask AI and then Your rules to compare.</DialogDescription>
    {editing ? <RuleForm r={editing === 'new' ? null : editing} done={async () => { await mutate(); setEditing(null); }} back={() => setEditing(null)} />
      : !data ? <div role="status" aria-label="Loading" className="h-32 animate-pulse rounded-2xl bg-tile" /> : <>
        {!data.items.length && <p className="rounded-2xl bg-tile p-5 text-sm">No rules yet.{may ? ' Start with four common ones and change them, or write your own.' : ' An owner or admin can add them.'}</p>}
        <ul className="space-y-2">{data.items.map((r) => <li key={r.id} className="flex items-start gap-2 rounded-2xl border bg-tile p-4 text-sm"><div className="min-w-0 flex-1"><p className="font-medium">{r.title}</p><p className="mt-1 text-muted-foreground">{r.rule}</p></div>{may && <><button className={icon} aria-label={`Change ${r.title}`} onClick={() => setEditing(r)}><PencilSimpleIcon size={17} /></button><button className={icon} aria-label={`Delete ${r.title}`} onClick={async () => { try { await api(`/review-rules/${r.id}`, json({}, 'DELETE')); await mutate(); } catch (e) { toast.error(errorMessage(e)); } }}><TrashIcon size={17} /></button></>}</li>)}</ul>
        {may && <div className="flex flex-wrap gap-2"><Button onClick={() => setEditing('new')}>Add a rule</Button>{!data.items.length && <Button variant="outline" onClick={async () => { try { for (const r of STARTERS) await api('/review-rules', json(r)); } catch (e) { toast.error(errorMessage(e)); } await mutate(); }}>Use four common rules</Button>}</div>}</>}
  </DialogContent></Dialog></>;
}
function RuleForm({ r, done, back }: { r: ReviewRuleDto | null; done: () => Promise<void>; back: () => void }) {
  const f = useZodForm(reviewRuleBody, async (body) => { await (r ? api(`/review-rules/${r.id}`, json(body, 'PUT')) : api('/review-rules', json(body))); await done(); });
  const area = (name: 'rule' | 'wording', label: string, rows: number, hint: string) => <div className="space-y-2"><Label htmlFor={name}>{label}</Label><textarea id={name} name={name} rows={rows} defaultValue={r?.[name]} placeholder={hint} maxLength={name === 'rule' ? 1000 : 3000} aria-invalid={!!f.errors[name]} aria-describedby={f.errors[name] ? `${name}-note` : undefined} className="w-full rounded-lg border border-input bg-panel px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50" />{f.errors[name] && <p id={`${name}-note`} className="text-sm text-destructive">{f.errors[name]}</p>}</div>;
  return <form onSubmit={f.onSubmit} noValidate className="animate-enter space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Name" name="title" maxLength={100} defaultValue={r?.title} autoFocus error={f.errors.title} />{area('rule', 'What we accept', 3, 'For example: We pay invoices within 30 days, not sooner.')}{area('wording', 'Wording we like (optional)', 4, 'A clause your lawyer approved')}<div className="flex gap-2"><Button type="button" variant="outline" onClick={back}>Back</Button><SubmitButton busy={f.busy}>Save rule</SubmitButton></div></form>;
}
