'use client';
import { AI_KINDS, type AiAnswer, type AiContract, type AiKind, type AiResults, type AiStateDto, type AiSummary, CURRENCIES, type Currency, type FieldInput, type Quoted, type SuggestionDto } from '@/shared';
import { CheckCircleIcon, CopyIcon, SparkleIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { ContractDialog, type ContractStart } from '@/components/proposal/contracts';
import { FIELD_LABEL } from '@/components/editor/field-view';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, errorMessage, json } from '@/lib/api';
import { plural, shortDate } from '@/lib/format';
import { useMe } from '@/lib/hooks';
import { SelectField, Tabs, useCan, useFeature } from './parts';
import { useSettings } from './settings';
import { VERDICT } from './verdict';

/** Shown only when it would really work: keys are set, the team allows it and the plan includes it. */
export function useAi() { const { data } = useSettings(), { data: me } = useMe(), send = useCan('send'); return send && !!data?.aiAvailable && data.aiEnabled && !!me?.workspace.plan.limits.ai; }
type DocKind = Exclude<AiKind, 'proposal' | 'search'>;
const ABOUT: Record<DocKind, { text: string; start: string }> = {
  summary: { text: 'A short summary with the main points, and where each one is written.', start: 'Sum it up' },
  fields: { text: 'Looks for places to sign and fill in. You see the list before anything is added.', start: 'Find fields' },
  contract: { text: 'Reads the parties, dates, value and notice period, so you can add them to your contracts.', start: 'Read the details' },
  ask: { text: 'Ask anything about this document. Every answer shows the words it comes from.', start: 'Ask' },
  review: { text: 'Compares this document with the rules your team wrote down on the Contracts page, and suggests wording where it differs.', start: 'Compare with our rules' },
  risks: { text: 'Points out clauses that are unusual or worth a question before you sign.', start: 'Check the clauses' },
};
export type SuggestedField = Pick<FieldInput, 'type' | 'page' | 'xPct' | 'yPct' | 'wPct' | 'hPct' | 'label' | 'required' | 'recipientId'>;
interface Props { documentId: string; name: string; kinds: DocKind[]; /** Whoever can get the suggested fields. Left out when you sign alone. */ people?: { id: string; name: string }[]; onFields?: (fields: SuggestedField[]) => void; envelopeId?: string | null; /** Runs first, so the AI sees what was saved. */ label?: string }
export function AiButton({ label = 'Ask AI', ...p }: Props) {
  const on = useAi(), [open, setOpen] = useState(false);
  if (!on) return null;
  return <><Button size="sm" variant="outline" aria-label={`${label}: ${p.name}`} onClick={() => setOpen(true)}><SparkleIcon />{label}</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="flex max-h-[92dvh] flex-col overflow-hidden sm:max-w-2xl"><DialogTitle>Read with AI</DialogTitle><DialogDescription className="truncate">{p.name}</DialogDescription>{open && <Panel {...p} close={() => setOpen(false)} />}</DialogContent></Dialog></>;
}
function Panel({ documentId, kinds, people, onFields, envelopeId, close }: Props & { close: () => void }) {
  const contracts = useFeature('proposals'), shown = kinds.filter((k) => (k !== 'fields' || onFields) && (k !== 'contract' || contracts)), [kind, setKind] = useState<DocKind>(shown[0]!), [busy, setBusy] = useState(false), [question, setQuestion] = useState(''), [storing, setStoring] = useState<ContractStart | null>(null);
  const { data, error, mutate } = useSWR<AiStateDto>(`/ai?documentId=${documentId}`, api, { refreshInterval: (d) => (d?.suggestions.some((x) => x.status === 'WORKING') ? 1500 : 0) });
  const x = data?.suggestions.find((y) => y.kind === kind);
  const ask = async () => { setBusy(true); try { await api('/ai/documents', json({ documentId, kind, ...(kind === 'ask' ? { question } : {}) })); setQuestion(''); await mutate(); } catch (e) { toast.error(errorMessage(e)); } setBusy(false); };
  const decide = async (accepted: boolean) => { try { await api(`/ai/suggestions/${x!.id}/decide`, json({ accepted })); } catch (e) { toast.error(errorMessage(e)); } await mutate(); };
  const start = kind === 'ask' ? <form className="flex w-full gap-2" onSubmit={(e) => { e.preventDefault(); void ask(); }}><Input aria-label="Your question" placeholder="For example: How can we end this?" maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)} className="h-10 flex-1" /><Button className="h-10" disabled={busy || question.trim().length < 3 || !data || data.used >= data.max}>Ask</Button></form> : <Button disabled={busy || !data || data.used >= data.max} onClick={() => void ask()}><SparkleIcon />{busy ? 'One moment' : ABOUT[kind].start}</Button>;
  return <><Tabs label="What to do" value={kind} onChange={setKind} items={shown.map((k) => ({ key: k, label: AI_KINDS[k] }))} />
    <div tabIndex={0} role="group" aria-label={AI_KINDS[kind]} aria-live="polite" className="min-h-40 flex-1 space-y-4 overflow-y-auto rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
      {error && !data ? <p role="alert" className="text-sm text-destructive">{errorMessage(error)}</p> : !data ? <Bars /> : !x || x.status === 'DISMISSED' ? <div className="flex flex-col items-start gap-4 rounded-2xl bg-tile p-5"><p className="text-sm">{ABOUT[kind].text}</p>{start}</div>
        : x.status === 'WORKING' ? <><p className="text-sm text-muted-foreground">Reading the document. This can take a minute, and you can close this window.</p><Bars /></>
        : x.status === 'FAILED' ? <div className="flex flex-col items-start gap-4 rounded-2xl bg-danger-soft p-5"><p className="text-sm text-destructive">{x.error ?? 'That did not work.'}</p>{start}</div>
        : <div key={x.id} className="animate-enter space-y-4">
          {kind === 'ask' && <Answer q={x.question!} r={x.result as AiAnswer} />}
          {kind === 'review' && <Review r={x.result as AiResults['review']} />}
          {kind === 'summary' && <Summary r={x.result as AiSummary} />}
          {kind === 'risks' && <Risks r={x.result as AiResults['risks']} />}
          {kind === 'contract' && <Contract r={x.result as AiContract} />}
          {kind === 'fields' && <Fields key={x.id} x={x as SuggestionDto<'fields'>} people={people} add={(f) => { onFields!(f); void decide(true); toast(`${plural(f.length, 'field')} added. Check where they are.`); close(); }} />}
          <div className="flex flex-wrap items-center gap-2">
            {kind === 'contract' && x.status === 'READY' && <Button onClick={() => setStoring(contractStart(x.result as AiContract, envelopeId ?? null))}>Add to contracts</Button>}
            {x.status === 'READY' && kind !== 'ask' && <Button variant="ghost" onClick={() => void decide(false)}>Dismiss</Button>}
            {x.status === 'ACCEPTED' && <p className="flex items-center gap-1.5 text-sm"><CheckCircleIcon size={18} weight="fill" className="text-good" />{kind === 'contract' ? 'Added to your contracts' : 'Added to the document'}</p>}
            {kind === 'ask' ? start : (x.status === 'ACCEPTED' || kind !== 'fields') && <Button variant="ghost" disabled={busy || data.used >= data.max} onClick={() => void ask()}>Ask again</Button>}
          </div></div>}
    </div>
    <p className="text-xs text-muted-foreground">AI makes mistakes, and this is not legal advice. Check it against the document. {data && `${data.used} of ${data.max} requests used this month.`}</p>
    <ContractDialog at={storing} close={() => setStoring(null)} done={() => { void decide(true); toast('Added to your contracts.'); }} /></>;
}
const Bars = () => <div role="status" aria-label="Working" className="space-y-3">{[92, 100, 78, 96, 60].map((w, i) => <div key={i} className="h-4 animate-pulse rounded-full bg-segment" style={{ width: `${w}%` }} />)}</div>;
/** The words in the document this comes from, or a warning when they are not there. */
export function Source({ q }: { q: Quoted }) {
  return q.found ? <p className="mt-1 text-xs text-muted-foreground">Page {q.page}: “{q.quote}”</p> : <p className="mt-1 flex gap-1 text-xs text-warn"><WarningCircleIcon size={14} className="mt-px shrink-0" />We could not find these words in the document. Check this one yourself.</p>;
}
const card = 'rounded-2xl border bg-tile p-4 text-sm';
const Summary = ({ r }: { r: AiSummary }) => <><p className="whitespace-pre-line text-sm leading-6">{r.summary}</p>{r.points.length > 0 && <ul className="space-y-2">{r.points.map((p, i) => <li key={i} className={card}>{p.text}<Source q={p} /></li>)}</ul>}</>;
const Answer = ({ q, r }: { q: string; r: AiAnswer }) => <div className={card}><p className="font-medium">{q}</p>{r.answered ? <><p className="mt-2 whitespace-pre-line leading-6">{r.answer}</p>{r.passages.map((p, i) => <Source key={i} q={p} />)}</> : <p className="mt-2">The document does not say, or we could not find where. Read it yourself to be sure.</p>}</div>;
const Review = ({ r }: { r: AiResults['review'] }) => <ul className="space-y-2">{r.items.map((x, i) => <li key={i} className={card}><div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${VERDICT[x.status][1]}`}>{VERDICT[x.status][0]}</span><h3 className="text-sm font-medium">{x.title}</h3></div>{x.why && <p className="mt-2">{x.why}</p>}{x.status !== 'missing' && <Source q={x} />}
  {x.wording && <div className="mt-3 rounded-xl border bg-panel p-3"><p className="text-xs text-muted-foreground">Suggested wording</p><p className="mt-1 whitespace-pre-line">{x.wording}</p><Button size="sm" variant="outline" className="mt-3" onClick={() => void navigator.clipboard.writeText(x.wording).then(() => toast('Copied.'), () => toast.error('Select the text and copy it yourself.'))}><CopyIcon />Copy<span className="sr-only"> the wording for {x.title}</span></Button></div>}</li>)}</ul>;
const LEVEL = { high: ['Ask first', 'bg-danger-soft text-destructive'], medium: ['Worth a look', 'bg-warn-soft text-warn'], low: ['Good to know', 'bg-segment text-menu'] } as const;
const Risks = ({ r }: { r: AiResults['risks'] }) => r.risks.length ? <ul className="space-y-2">{r.risks.map((x, i) => <li key={i} className={card}><div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${LEVEL[x.level][1]}`}>{LEVEL[x.level][0]}</span><h3 className="text-sm font-medium">{x.title}</h3></div><p className="mt-2">{x.why}</p>{x.ask && <p className="mt-1">You could ask: {x.ask}</p>}<Source q={x} /></li>)}</ul> : <p className={card}>Nothing stood out. That does not mean the document is free of risk.</p>;
function Contract({ r }: { r: AiContract }) {
  const rows: [string, ReactNode, Quoted | null][] = [
    ...r.parties.map((p): [string, ReactNode, Quoted] => [p.role || 'Party', p.name, p]), ['Starts', r.startsOn && shortDate(r.startsOn.date), r.startsOn], ['Ends', r.endsOn && shortDate(r.endsOn.date), r.endsOn], ['Renews by itself', r.renews && (r.renews.value ? 'Yes' : 'No'), r.renews],
    ['Notice', r.noticeDays && plural(r.noticeDays.value, 'day'), r.noticeDays], ['Value', r.value && `${r.value.amount.toLocaleString('en')} ${r.value.currency}`, r.value], ['Law', r.law?.text, r.law],
  ];
  return <><h3 className="text-base font-medium">{r.title}</h3><dl className="space-y-2">{rows.map(([k, v, q], i) => <div key={i} className={`${card} grid gap-x-4 sm:grid-cols-[9rem_1fr]`}><dt className="text-muted-foreground">{k}</dt><dd>{v ?? <span className="text-muted-foreground">Not in the document</span>}{q && v && <Source q={q} />}</dd></div>)}</dl></>;
}
function contractStart(r: AiContract, envelopeId: string | null): ContractStart {
  const known = r.value && Object.hasOwn(CURRENCIES, r.value.currency) ? (r.value.currency as Currency) : null;
  return { title: r.title, party: r.parties.map((p) => p.name).join(', ').slice(0, 120), envelopeId, startsOn: r.startsOn?.date, endsOn: r.endsOn?.date, renewMonths: r.renews?.value ? 12 : null, noticeDays: r.noticeDays ? Math.min(r.noticeDays.value, 365) : undefined, value: known ? Math.round(r.value!.amount * 10 ** CURRENCIES[known]) : null, currency: known ?? undefined };
}
function Fields({ x, people, add }: { x: SuggestionDto<'fields'>; people?: { id: string; name: string }[]; add: (f: SuggestedField[]) => void }) {
  const r = x.result!, [who, setWho] = useState<(string | null)[]>(() => r.people.map((_, i) => people?.[i]?.id ?? (people ? (people[0]?.id ?? null) : null))), [mine, setMine] = useState(0);
  const chosen = people ? r.fields.filter((f) => who[f.person]) : r.fields.filter((f) => f.person === mine);
  if (!r.fields.length) return <p className={card}>No places to sign or fill in were found. You can place fields by hand.</p>;
  return <><p className="text-sm">{plural(r.fields.length, 'place')} found{r.people.length > 1 && ` for ${plural(r.people.length, 'person', 'people')}`}.</p>
    {people ? <div className="grid gap-3 sm:grid-cols-2">{r.people.map((p, i) => <SelectField key={i} label={p} value={who[i] ?? ''} onChange={(e) => setWho(who.map((w, n) => (n === i ? e.target.value || null : w)))}><option value="">Leave these out</option>{people.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}</SelectField>)}</div> : r.people.length > 1 && <SelectField label="Which one are you?" value={mine} onChange={(e) => setMine(Number(e.target.value))}>{r.people.map((p, i) => <option key={i} value={i}>{p}</option>)}</SelectField>}
    <ul className="grid gap-x-6 gap-y-1.5 rounded-2xl border bg-tile p-4 text-sm sm:grid-cols-2">{chosen.map((f, i) => <li key={i} className="flex justify-between gap-3"><span className="min-w-0 truncate">{f.label || FIELD_LABEL[f.type]}<span className="text-muted-foreground">{f.label && `, ${FIELD_LABEL[f.type].toLowerCase()}`}</span></span><span className="shrink-0 text-muted-foreground">page {f.page}</span></li>)}</ul>
    {x.status === 'READY' && <Button disabled={!chosen.length} onClick={() => add(chosen.map(({ person, ...f }) => ({ ...f, recipientId: people ? who[person]! : null })))}>Add {plural(chosen.length, 'field')}</Button>}</>;
}
