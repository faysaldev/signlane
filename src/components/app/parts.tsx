'use client';
import { type Feature, FEATURE_TEXT, featureVerb, type Permission } from '@/shared';
import { LockSimpleIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import Link from 'next/link';
import { type ComponentProps, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Folder } from '@/components/art/folder';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage } from '@/lib/api';
import { useMe } from '@/lib/hooks';

export const useCan = (p: Permission) => !!useMe().data?.workspace.can.includes(p);
export const useFeature = (f: Feature) => { const { data } = useMe(); return !data || data.workspace.plan.limits[f]; };
export const box = 'rounded-card border bg-tile p-6 space-y-5';
export const selectClass = 'h-11 w-full rounded-lg border border-input bg-panel px-2.5 text-sm shadow-xs';
export const headRow = 'text-left text-muted-foreground [&>th]:h-12 [&>th]:bg-muted [&>th]:font-normal';
export const bodyRow = 'stagger animate-row transition-colors duration-200 hover:bg-segment! [&>td]:h-17 [&>td]:border-b [&:last-child>td]:border-0';
export const nth = (i: number) => ({ '--i': i }) as React.CSSProperties;

export function SelectField({ label, hint, className, children, ...props }: ComponentProps<'select'> & { label: string; hint?: string }) {
  const id = useId();
  return <div className={cn('space-y-2', className)}><Label htmlFor={id}>{label}</Label><select id={id} aria-describedby={hint ? `${id}-note` : undefined} {...props} className={selectClass}>{children}</select>{hint && <p id={`${id}-note`} className="text-sm text-muted-foreground">{hint}</p>}</div>;
}
export function Switch({ children, className, ...props }: ComponentProps<'input'>) {
  return <label className={cn('flex cursor-pointer items-center gap-2.5 text-sm', className)}><input type="checkbox" role="switch" className="peer sr-only" {...props} /><span aria-hidden className="relative h-6 w-10 shrink-0 rounded-full bg-[#85857d] transition-colors duration-200 after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-raised after:shadow-soft after:transition-transform after:duration-200 after:ease-enter peer-checked:bg-ring peer-checked:after:translate-x-4 peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 peer-disabled:opacity-50" />{children}</label>;
}
/** Search inside one list. It waits until someone stops typing before it asks. */
export function SearchBox({ label, value, onChange, className }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  const [text, setText] = useState(value), latest = useRef(onChange); latest.current = onChange;
  useEffect(() => { if (text.trim() === value) return; const t = setTimeout(() => latest.current(text.trim()), 250); return () => clearTimeout(t); }, [text, value]);
  return <div className={cn('relative w-full max-w-sm', className)}><MagnifyingGlassIcon size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-menu" /><Input type="search" aria-label={label} placeholder={label} maxLength={100} value={text} onChange={(e) => setText(e.target.value)} className="pl-9" /></div>;
}
/** On a narrow screen the chosen tab can sit outside the part you see. Only the row itself scrolls. */
const intoView = (e: HTMLElement | null) => { const row = e?.parentElement; if (e && row && row.scrollWidth > row.clientWidth) row.scrollLeft = e.offsetLeft - row.offsetLeft - (row.clientWidth - e.clientWidth) / 2; };
export function Tabs<T extends string | number | undefined>({ label, items, value, onChange }: { label: string; items: readonly { key: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return <div role="group" aria-label={label} className="flex w-fit max-w-full shrink-0 overflow-x-auto rounded-xl bg-segment p-1">{items.map((t) => <button key={t.label} ref={value === t.key ? intoView : undefined} aria-pressed={value === t.key} onClick={() => onChange(t.key)} className={cn('flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm transition-[background-color,box-shadow] duration-200', value === t.key ? 'bg-raised shadow-soft' : 'text-menu hover:text-foreground')}>{t.label}{t.count !== undefined && <span className="text-menu">{t.count}</span>}</button>)}</div>;
}
export const Loading = ({ rows = 4 }: { rows?: number }) => <div className="space-y-2" aria-label="Loading" role="status">{Array.from({ length: rows }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-tile" />)}</div>;
export const LoadError = ({ error, retry }: { error: unknown; retry: () => void }) => <div role="alert" className="rounded-card bg-tile p-10 text-center"><p>{errorMessage(error)}</p><Button variant="outline" className="mt-4" onClick={retry}>Try again</Button></div>;
export const Empty = ({ art = <Folder tone="blue" />, title, text, children }: { art?: ReactNode; title: string; text: string; children?: ReactNode }) => <div className="group flex animate-enter flex-col items-center gap-4 rounded-card bg-tile px-6 py-12 text-center">{art}<h2 className="text-xl">{title}</h2><p className="max-w-sm text-sm text-muted-foreground">{text}</p>{children}</div>;
export function Pager({ page, total, size, onPage }: { page: number; total: number; size: number; onPage: (n: number) => void }) {
  const last = Math.max(1, Math.ceil(total / size));
  if (last === 1) return null;
  return <div className="flex items-center justify-end gap-3 text-sm"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button><span>Page {page} of {last}</span><Button size="sm" variant="outline" disabled={page >= last} onClick={() => onPage(page + 1)}>Next</Button></div>;
}
/** Says what a plan would add, instead of a button that does nothing. */
export function Upgrade({ feature }: { feature: Feature }) {
  const billing = useCan('billing');
  return <Empty art={<Folder tone="orange"><LockSimpleIcon size={30} className="text-[#5d210b]" /></Folder>} title={`${FEATURE_TEXT[feature]} ${featureVerb(feature)} not in your plan`} text={billing ? 'Choose a plan that includes it. Everything you made so far stays as it is.' : 'The owner of your team can change the plan.'}>{billing && <Button asChild><Link href="/billing">See plans</Link></Button>}</Empty>;
}
/** A question before something that cannot be undone. */
export function Confirm({ open, onClose, title, text, yes, no = 'Keep it', danger = true, act }: { open: boolean; onClose: () => void; title: string; text: string; yes: string; no?: string; danger?: boolean; act: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  return <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}><DialogContent><DialogTitle>{title}</DialogTitle><DialogDescription>{text}</DialogDescription><div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={onClose}>{no}</Button><Button variant={danger ? 'destructive' : 'default'} disabled={busy} onClick={async () => { setBusy(true); try { await act(); onClose(); } catch (e) { toast.error(errorMessage(e)); } setBusy(false); }}>{busy ? 'One moment' : yes}</Button></div></DialogContent></Dialog>;
}
export async function copyText(text: string, done: string) { try { await navigator.clipboard.writeText(text); toast(done); } catch { toast.error('Copying was blocked. Select the text and copy it.'); } }
export function saveCsv(file: { name: string; csv: string }) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([file.csv], { type: 'text/csv;charset=utf-8' }));
  a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
