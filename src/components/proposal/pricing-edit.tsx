'use client';
import { type Currency, money, percent, type PriceItem, type PricingBlock, type ProductDto, qty, sumRows, totals, unitPrice } from '@/shared';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, SlidersHorizontalIcon, TagIcon, TrashIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useDeferredValue, useState } from 'react';
import useSWR from 'swr';
import { Switch } from '@/components/app/parts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { HundredthsInput, inputClass, MoneyInput } from './inputs';
import { itemFrom, newItem } from './use-proposal';

const icon = 'flex size-9 shrink-0 items-center justify-center rounded-lg text-menu hover:bg-well disabled:opacity-40';
const KIND = { fixed: 'Always included', optional: 'Optional, the client decides', choice: 'One of several options' } as const;
const safe = (b: PricingBlock) => { try { return totals([b]); } catch { return null; } };
export function PricingEdit({ block: b, currency, onChange }: { block: PricingBlock; currency: Currency; onChange: (b: PricingBlock) => void }) {
  const [open, setOpen] = useState<string | null>(null), [picking, setPicking] = useState(false), t = safe(b), net = new Map(t?.lines.map((l) => [l.id, l.net]));
  const set = (id: string, p: Partial<PriceItem>) => onChange({ ...b, items: b.items.map((i) => (i.id === id ? { ...i, ...p } : i)) });
  const move = (at: number, by: number) => { const items = [...b.items], [x] = items.splice(at, 1); items.splice(at + by, 0, x!); onChange({ ...b, items }); };
  const cell = 'space-y-1 text-xs text-[#50504b]';
  return (
    <div className="space-y-3" style={{ fontFamily: 'var(--font-jakarta)', fontSize: 14 }}>
      <input aria-label="Title of the price table" placeholder="Title" value={b.title} maxLength={200} onChange={(e) => onChange({ ...b, title: e.target.value })} className="w-full rounded-lg bg-transparent py-1 text-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" />
      {!b.items.length && <p className="rounded-2xl bg-tile p-5 text-center text-muted-foreground">Add the first thing you charge for.</p>}
      <ul className="!m-0 !list-none space-y-2 !p-0">{b.items.map((i, n) => { const name = i.name || `line ${n + 1}`, kind = i.optional ? 'optional' : i.choice ? 'choice' : 'fixed', tier = unitPrice(i, i.quantity); return (
        <li key={i.id} className="rounded-2xl border bg-card-soft p-3">
          <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_7rem_6.5rem_auto]">
            <label className={cn(cell, 'col-span-2 sm:col-span-1')}>Item<input aria-label={`Name of ${`line ${n + 1}`}`} value={i.name} maxLength={200} placeholder="Name" onChange={(e) => set(i.id, { name: e.target.value })} className={inputClass} /></label>
            <label className={cell}>Quantity<HundredthsInput aria-label={`Quantity of ${name}`} min={1} value={i.quantity} onValue={(quantity) => set(i.id, { quantity, ...(i.editable ? { min: Math.min(i.min, quantity), max: Math.max(i.max, quantity) } : {}) })} /></label>
            <label className={cell}>Price<MoneyInput aria-label={`Price of ${name}`} currency={currency} value={i.price} onValue={(price) => set(i.id, { price })} /></label>
            <p className={cn(cell, 'text-right')}>Amount<span className="flex h-10 items-center justify-end text-sm font-medium tabular-nums text-foreground">{t ? money(net.get(i.id)!, currency) : 'Too high'}</span></p>
            <div className="flex justify-end"><button type="button" className={icon} aria-expanded={open === i.id} aria-label={`Options for ${name}`} onClick={() => setOpen(open === i.id ? null : i.id)}><SlidersHorizontalIcon size={17} /></button><button type="button" className={icon} aria-label={`Delete ${name}`} onClick={() => onChange({ ...b, items: b.items.filter((x) => x !== i) })}><TrashIcon size={17} /></button></div>
          </div>
          {open !== i.id && (kind !== 'fixed' || i.discount > 0 || i.tax > 0 || i.every !== 'once' || i.editable || tier !== i.price) && <p className="mt-2 text-xs text-muted-foreground">{[kind === 'optional' && 'Optional', kind === 'choice' && `Option for ${i.choice}`, i.discount > 0 && `${percent(i.discount)} off`, i.tax > 0 && `plus ${percent(i.tax)} tax`, i.every !== 'once' && `per ${i.every}`, i.editable && `client can choose ${qty(i.min)} to ${qty(i.max)}`, tier !== i.price && `volume price ${money(tier, currency)}`].filter(Boolean).join(' · ')}</p>}
          {open === i.id && <div className="mt-4 grid animate-enter gap-4 border-t border-dashed pt-4 sm:grid-cols-2">
            <label className={cn(cell, 'sm:col-span-2')}>Description<textarea value={i.description} maxLength={1000} rows={2} onChange={(e) => set(i.id, { description: e.target.value })} className={cn(inputClass, 'h-auto py-2')} /></label>
            <label className={cell}>Unit, such as hours<input value={i.unit} maxLength={30} onChange={(e) => set(i.id, { unit: e.target.value })} className={inputClass} /></label>
            <label className={cell}>Charged<select value={i.every} onChange={(e) => set(i.id, { every: e.target.value as PriceItem['every'] })} className={inputClass}><option value="once">Once</option><option value="month">Every month</option><option value="year">Every year</option></select></label>
            <label className={cell}>Discount in %<HundredthsInput max={10_000} value={i.discount} onValue={(discount) => set(i.id, { discount })} /></label>
            <label className={cell}>Tax in %<HundredthsInput max={10_000} value={i.tax} onValue={(tax) => set(i.id, { tax })} /></label>
            <label className={cell}>This line is<select value={kind} onChange={(e) => { const k = e.target.value; set(i.id, { optional: k === 'optional', choice: k === 'choice' ? b.items.find((x) => x.choice)?.choice || 'Package' : '', on: k === 'fixed' || (k === 'choice' && !b.items.some((x) => x !== i && x.choice && x.on)) }); }} className={inputClass}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            {kind === 'choice' && <label className={cell}>Group, the same for every option<input value={i.choice} maxLength={60} onChange={(e) => e.target.value.trim() && set(i.id, { choice: e.target.value })} className={inputClass} /></label>}
            {kind === 'optional' && <Switch checked={i.on} onChange={(e) => set(i.id, { on: e.target.checked })} className="self-end pb-2">Switched on at first</Switch>}
            {kind === 'choice' && <Switch checked={i.on} onChange={(e) => onChange({ ...b, items: b.items.map((x) => (x.id === i.id ? { ...x, on: e.target.checked } : x.choice === i.choice && e.target.checked ? { ...x, on: false } : x)) })}>Chosen at first</Switch>}
            <div className="flex flex-wrap items-end gap-3 sm:col-span-2"><Switch checked={i.editable} onChange={(e) => set(i.id, { editable: e.target.checked, min: Math.min(i.min, i.quantity), max: Math.max(i.max, i.quantity) })} className="pb-2">Client can change the quantity</Switch>{i.editable && <><label className={cell}>Lowest<HundredthsInput className="w-24" min={1} max={i.quantity} value={i.min} onValue={(min) => set(i.id, { min })} /></label><label className={cell}>Highest<HundredthsInput className="w-24" min={i.quantity} value={i.max} onValue={(max) => set(i.id, { max })} /></label></>}</div>
            <div className="flex gap-1 sm:col-span-2"><button type="button" className={icon} disabled={!n} aria-label={`Move ${name} up`} onClick={() => move(n, -1)}><ArrowUpIcon size={16} /></button><button type="button" className={icon} disabled={n === b.items.length - 1} aria-label={`Move ${name} down`} onClick={() => move(n, 1)}><ArrowDownIcon size={16} /></button></div>
          </div>}
        </li>); })}</ul>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={b.items.length >= 200} onClick={() => onChange({ ...b, items: [...b.items, newItem()] })}><PlusIcon />Add line</Button><Button type="button" size="sm" variant="outline" disabled={b.items.length >= 200} onClick={() => setPicking(true)}><TagIcon />From catalogue</Button></div>
        <div className="ml-auto w-64 space-y-2"><label className="flex items-center justify-between gap-3 text-sm">Discount on everything in %<HundredthsInput max={10_000} value={b.discount} onValue={(discount) => onChange({ ...b, discount })} className="w-20 shrink-0" /></label>
          {t ? <dl className="space-y-1 text-sm">{sumRows(t, currency).map((r) => <div key={r.label} className={cn('flex justify-between gap-4 tabular-nums', r.strong && 'text-base font-medium')}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl> : <p role="alert" className="text-destructive">This total is too high.</p>}</div>
      </div>
      <ProductPicker open={picking} close={() => setPicking(false)} currency={currency} pick={(p, all) => onChange({ ...b, items: [...b.items.filter((i) => i.name || i.price), itemFrom(p, all)] })} />
    </div>
  );
}
function ProductPicker({ open, close, currency, pick }: { open: boolean; close: () => void; currency: Currency; pick: (p: ProductDto, all: ProductDto[]) => void }) {
  const [text, setText] = useState(''), q = useDeferredValue(text.trim().toLowerCase()), { data } = useSWR<{ items: ProductDto[] }>(open ? `/products?currency=${currency}` : null, api), items = data?.items.filter((p) => `${p.name} ${p.sku}`.toLowerCase().includes(q));
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}><DialogContent><DialogTitle>Add from the catalogue</DialogTitle><DialogDescription>Products priced in {currency}.</DialogDescription>
      <Input type="search" aria-label="Search products" placeholder="Search by name or code" value={text} onChange={(e) => setText(e.target.value)} />
      <ul className="max-h-80 space-y-1 overflow-y-auto">{items?.map((p) => <li key={p.id}><button type="button" onClick={() => { pick(p, data!.items); close(); }} className="flex w-full items-center justify-between gap-4 rounded-xl p-3 text-left text-sm hover:bg-segment"><span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="block truncate text-xs text-menu">{[p.sku, p.parts.length > 0 && 'Bundle', p.tiers.length > 0 && 'Volume prices'].filter(Boolean).join(' · ')}</span></span><span className="shrink-0 tabular-nums">{money(p.price, currency)}{p.every !== 'once' && ` per ${p.every}`}</span></button></li>)}</ul>
      {items && !items.length && <p role="status" className="pb-4 text-center text-sm text-muted-foreground">{q ? 'Nothing matches that.' : `No products in ${currency} yet. An owner or admin can add them under Catalogue.`}</p>}
    </DialogContent></Dialog>
  );
}
