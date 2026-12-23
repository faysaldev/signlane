'use client';
import { type Block, CALC_NOTE, calcLetter, calculate, type CalculatorBlock, type CalcPrices, type Currency, describeEmbed, EMBED_SITES, embedOf, fillVariables, formulaProblem, qty } from '@/shared';
import { ArrowSquareOutIcon, CalendarDotsIcon, PlusIcon, PresentationIcon, TrashIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { HundredthsInput, inputClass } from './inputs';

type Embed = Extract<Block, { type: 'embed' }>;
const ui = { fontFamily: 'var(--font-jakarta)', fontSize: 14 } as const;

/** Someone else's page. It is loaded only after a press, and it is told nothing about the reader. */
export function EmbedShown({ block: b, values }: { block: Embed; values: Record<string, string> }) {
  const [on, setOn] = useState(false), v = embedOf(b.url), title = describeEmbed(b, values);
  if (!v) return null;
  const I = v.meeting ? CalendarDotsIcon : PresentationIcon, site = EMBED_SITES[v.site], tall = v.meeting ? 'h-[42rem] max-h-[85dvh]' : 'aspect-video';
  return <div className="my-4">
    {on ? <iframe title={title} src={v.src} sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" allow="fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className={cn('w-full rounded-2xl border bg-white', tall)} />
      : <button type="button" onClick={() => setOn(true)} className="group flex min-h-44 w-full flex-col items-center justify-center gap-4 rounded-2xl bg-[#1d2625] p-6 text-center text-white"><span className="flex size-16 items-center justify-center rounded-full bg-white text-[#0f0f0f] transition-transform duration-500 ease-enter group-hover:scale-105"><I size={28} /></span><span>{title}<span className="block text-xs text-white/80">Loads from {site} when you press it</span></span></button>}
    <p className="pp-quiet !mt-2 !text-xs"><a href={b.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1">Open {site} in a new tab<ArrowSquareOutIcon size={13} /></a></p>
  </div>;
}
export function EmbedEdit({ block: b, onChange }: { block: Embed; onChange: (b: Embed) => void }) {
  const v = embedOf(b.url);
  return <div className="grid gap-3 sm:grid-cols-2" style={ui}><label className="space-y-1 text-xs text-menu">Link<input type="url" value={b.url} aria-invalid={!!b.url && !v} placeholder="https://calendly.com/your name" onChange={(e) => onChange({ ...b, url: e.target.value.trim() })} className={inputClass} /></label><label className="space-y-1 text-xs text-menu">Title<input value={b.title} maxLength={200} placeholder={v?.meeting === false ? '' : 'Book a meeting'} onChange={(e) => onChange({ ...b, title: e.target.value })} className={inputClass} /></label>
    <p className="text-xs text-muted-foreground sm:col-span-2">{v ? `${EMBED_SITES[v.site]}. Your client presses it to load it. The PDF shows a link instead.` : `Works with ${Object.values(EMBED_SITES).join(', ')}.`}</p></div>;
}

/** The reader tries their own numbers. Nothing they enter is saved or sent. */
export function CalculatorShown({ block: b, values, prices, currency }: { block: CalculatorBlock; values: Record<string, string>; prices: CalcPrices; currency: Currency }) {
  const [filled, setFilled] = useState<Record<string, number>>({}), base = useId(), text = (t: string) => fillVariables(t, values), out = calculate(b, prices, currency, filled);
  return <div className="my-4 space-y-5 rounded-2xl border p-4 sm:p-6">{b.title && <h3 className="!m-0">{text(b.title)}</h3>}
    <div className="space-y-4">{b.inputs.map((x) => { const v = Math.min(filled[x.id] ?? x.value, x.max), id = `${base}${x.id}`, set = (n: number) => setFilled({ ...filled, [x.id]: n }); return (
      <div key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2"><label htmlFor={id} className="min-w-0 break-words">{text(x.label)}</label><span className="flex items-center gap-2"><HundredthsInput id={id} max={x.max} value={v} onValue={set} className="w-24" />{x.unit && <span className="text-[.9em]">{text(x.unit)}</span>}</span>
        <input type="range" aria-label={`${text(x.label)}, up to ${qty(x.max)}`} min={0} max={x.max} step={Math.max(1, 10 ** Math.floor(Math.log10(x.max / 100)))} value={v} onChange={(e) => set(Number(e.target.value))} className="col-span-2 h-6 w-full" style={{ accentColor: 'var(--pp-accent)' }} /></div>); })}</div>
    <dl aria-live="polite" className="!m-0 grid gap-3 sm:grid-cols-2">{out.map((r, i) => <div key={i} className="rounded-xl bg-[#f4f4f1] p-4"><dt className="text-[.9em]">{text(r.label)}</dt><dd className="!m-0 break-words text-[1.7em] font-semibold tabular-nums" style={{ color: 'var(--pp-accent)' }}>{r.value}</dd></div>)}</dl>
    <p className="pp-quiet !m-0 !text-xs">{CALC_NOTE}</p></div>;
}
const EXAMPLES = ['A * B * 4', '(A * B * 12) - price', 'price / (A * B)'];
interface Example { name: string; title: string; inputs: Omit<CalculatorBlock['inputs'][number], 'id'>[]; results: CalculatorBlock['results'] }
export const CALC_EXAMPLES: Example[] = [
  { name: 'Time saved', title: 'What this could save you', inputs: [{ label: 'Hours spent on this each week', value: 500, max: 4000, unit: 'hours' }, { label: 'Cost of one hour', value: 4000, max: 20_000, unit: '' }], results: [{ label: 'What it costs you in a year now', formula: 'A * B * 52', show: 'money' }, { label: 'What is left after our price', formula: '(A * B * 52) - price', show: 'money' }] },
  { name: 'More customers', title: 'What new customers could bring in', inputs: [{ label: 'New customers in a month', value: 300, max: 10_000, unit: 'customers' }, { label: 'What one customer spends', value: 25_000, max: 500_000, unit: '' }], results: [{ label: 'Extra income in a year', formula: 'A * B * 12', show: 'money' }, { label: 'New customers that pay for this', formula: 'price / B', show: 'number' }] },
  { name: 'Cost for each person', title: 'What it costs for each person', inputs: [{ label: 'People who will use it', value: 1000, max: 50_000, unit: 'people' }], results: [{ label: 'Price for each person', formula: 'price / A', show: 'money' }] },
];
export function CalculatorEdit({ block: b, onChange, currency }: { block: CalculatorBlock; onChange: (b: CalculatorBlock) => void; currency: Currency }) {
  const input = (i: number, p: Partial<CalculatorBlock['inputs'][number]>) => onChange({ ...b, inputs: b.inputs.map((x, y) => (y === i ? { ...x, ...p } : x)) }), result = (i: number, p: Partial<CalculatorBlock['results'][number]>) => onChange({ ...b, results: b.results.map((x, y) => (y === i ? { ...x, ...p } : x)) });
  const bin = 'flex size-10 shrink-0 items-center justify-center rounded-lg text-menu hover:bg-well disabled:opacity-40', label = 'space-y-1 text-xs text-menu';
  const start = (x: Example) => onChange({ ...b, title: x.title, inputs: x.inputs.map((i) => ({ ...i, id: crypto.randomUUID() })), results: x.results });
  return <div className="space-y-5" style={ui}><div role="group" aria-label="Start from an example" className="flex flex-wrap items-center gap-2 text-xs text-menu">Start from{CALC_EXAMPLES.map((x) => <Button key={x.name} type="button" size="xs" variant="outline" aria-pressed={b.title === x.title} onClick={() => start(x)}>{x.name}</Button>)}</div><label className={cn(label, 'block')}>Title<input value={b.title} maxLength={200} onChange={(e) => onChange({ ...b, title: e.target.value })} className={inputClass} /></label>
    <fieldset className="space-y-3"><legend className="mb-2 text-sm font-medium">Numbers your client can change</legend>{b.inputs.map((x, i) => <div key={x.id} className="grid grid-cols-2 items-end gap-2 rounded-xl border p-3 sm:grid-cols-[2rem_minmax(0,1fr)_6rem_6rem_6rem_2.5rem]"><span aria-hidden className="hidden h-10 items-center justify-center rounded-lg bg-well font-medium sm:flex">{calcLetter(i)}</span><label className={cn(label, 'col-span-2 sm:col-span-1')}>Name of {calcLetter(i)}<input value={x.label} maxLength={100} onChange={(e) => input(i, { label: e.target.value })} className={inputClass} /></label><label className={label}>Starts at<HundredthsInput value={x.value} onValue={(value) => input(i, { value, max: Math.max(x.max, value) })} /></label><label className={label}>Highest<HundredthsInput min={100} value={x.max} aria-invalid={x.value > x.max} onValue={(max) => input(i, { max })} /></label><label className={label}>Unit<input value={x.unit} maxLength={30} placeholder="hours" onChange={(e) => input(i, { unit: e.target.value })} className={inputClass} /></label><button type="button" className={bin} disabled={b.inputs.length === 1} aria-label={`Delete number ${calcLetter(i)}`} onClick={() => onChange({ ...b, inputs: b.inputs.filter((_, y) => y !== i) })}><TrashIcon size={16} /></button></div>)}
      <Button type="button" size="sm" variant="outline" disabled={b.inputs.length >= 6} onClick={() => onChange({ ...b, inputs: [...b.inputs, { id: crypto.randomUUID(), label: '', value: 1000, max: 10_000, unit: '' }] })}><PlusIcon />Number</Button></fieldset>
    <fieldset className="space-y-3"><legend className="mb-2 text-sm font-medium">What to work out</legend>{b.results.map((r, i) => { const wrong = formulaProblem(r.formula, b.inputs.length); return <div key={i} className="space-y-1"><div className="grid grid-cols-[minmax(0,1fr)_2.5rem] items-end gap-2 rounded-xl border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem_2.5rem]"><label className={cn(label, 'max-sm:col-span-2')}>Name<input value={r.label} maxLength={100} onChange={(e) => result(i, { label: e.target.value })} className={inputClass} /></label><label className={cn(label, 'max-sm:col-span-2')}>Formula<input value={r.formula} maxLength={200} spellCheck={false} autoCapitalize="off" aria-invalid={!!r.formula && !!wrong} onChange={(e) => result(i, { formula: e.target.value })} className={cn(inputClass, 'tabular-nums')} /></label><label className={label}>Shown as<select value={r.show} onChange={(e) => result(i, { show: e.target.value as typeof r.show })} className={inputClass}><option value="money">Money</option><option value="number">Number</option><option value="percent">Percent</option></select></label><button type="button" className={bin} disabled={b.results.length === 1} aria-label={`Delete result ${i + 1}`} onClick={() => onChange({ ...b, results: b.results.filter((_, y) => y !== i) })}><TrashIcon size={16} /></button></div></div>; })}
      <Button type="button" size="sm" variant="outline" disabled={b.results.length >= 4} onClick={() => onChange({ ...b, results: [...b.results, { label: '', formula: 'A', show: 'number' }] })}><PlusIcon />Result</Button></fieldset>
    <p className="text-xs text-muted-foreground">Use the letters above, numbers, + - * / and brackets. The words price, monthly and yearly stand for what your client chose, in {currency}. For example {EXAMPLES.join(', or ')}.</p></div>;
}
