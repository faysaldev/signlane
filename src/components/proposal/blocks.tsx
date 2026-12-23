'use client';
import { type Block, type Currency, plainDoc, type RichText, videoOf } from '@/shared';
import { ImageIcon, MinusIcon, PlusIcon, TextTIcon, TrashIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Switch } from '@/components/app/parts';
import { Button } from '@/components/ui/button';
import { errorMessage, uploadFile } from '@/lib/api';
import { CalculatorEdit, EmbedEdit } from './extras';
import { inputClass } from './inputs';
import { PricingEdit } from './pricing-edit';
import { RichTextEdit } from './rich-text';

type Of<T extends Block['type']> = Extract<Block, { type: T }>;
export type Assets = { urls: Record<string, string>; add: (id: string, url: string) => void };
const ui = { fontFamily: 'var(--font-jakarta)', fontSize: 14 } as const;
export const BLOCK_NAME: Record<Block['type'], string> = { text: 'Text', image: 'Picture', video: 'Video', table: 'Table', columns: 'Columns', pagebreak: 'Page break', pricing: 'Price table', calculator: 'Calculator', embed: 'Meeting or page' };

/** Lets someone choose a picture, uploads it and gives back a block. */
export function usePicture(assets: Assets) {
  const input = useRef<HTMLInputElement>(null), then = useRef<(b: Of<'image'>) => void>(() => {}), [busy, setBusy] = useState(false);
  const field = <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Choose a picture" tabIndex={-1} className="sr-only" onChange={async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    if (f.size > 15 * 1024 * 1024) return void toast.error('This picture is too large. Use one under 15 MB.');
    setBusy(true);
    try { const a = await uploadFile<{ id: string; url: string }>(f, undefined, '/proposal-images'); assets.add(a.id, a.url); then.current({ id: crypto.randomUUID(), type: 'image', assetId: a.id, alt: '', width: 100 }); } catch (x) { toast.error(errorMessage(x)); }
    setBusy(false);
  }} />;
  return { field, busy, choose: (next: (b: Of<'image'>) => void) => { then.current = next; input.current?.click(); } };
}
export function BlockEdit({ block: b, onChange, label, currency, assets, custom, error }: { block: Block; onChange: (b: Block) => void; label: string; currency: Currency; assets: Assets; custom: string[]; error?: string }) {
  const inner = b.type === 'text' ? <RichTextEdit value={b.doc} label={label} custom={custom} onChange={(doc) => onChange({ ...b, doc })} />
    : b.type === 'image' ? <ImageEdit block={b} onChange={onChange} assets={assets} /> : b.type === 'video' ? <VideoEdit block={b} onChange={onChange} /> : b.type === 'table' ? <TableEdit block={b} onChange={onChange} />
    : b.type === 'columns' ? <ColumnsEdit block={b} onChange={onChange} label={label} assets={assets} custom={custom} /> : b.type === 'pricing' ? <PricingEdit block={b} currency={currency} onChange={onChange} />
    : b.type === 'embed' ? <EmbedEdit block={b} onChange={onChange} /> : b.type === 'calculator' ? <CalculatorEdit block={b} currency={currency} onChange={onChange} />
    : <div className="flex items-center gap-4 py-2 text-sm text-muted-foreground" style={ui}><span className="flex-1 border-t border-dashed" />New page from here<span className="flex-1 border-t border-dashed" /></div>;
  return <>{inner}{error && <p role="alert" className="!mb-0 !mt-2 text-destructive" style={ui}>{error}</p>}</>;
}
function ImageEdit({ block: b, onChange, assets }: { block: Of<'image'>; onChange: (b: Of<'image'>) => void; assets: Assets }) {
  const [src] = useState(() => assets.urls[b.assetId]);
  return <div>{src ? <img src={src} alt={b.alt} style={{ width: `${b.width}%` }} /> : <div className="flex h-32 items-center justify-center rounded-2xl bg-tile"><ImageIcon size={28} aria-label="This picture is missing" /></div>}
    <div className="flex flex-wrap items-center gap-3" style={ui}><input aria-label="What the picture shows" placeholder="Describe the picture for people who cannot see it" value={b.alt} maxLength={200} onChange={(e) => onChange({ ...b, alt: e.target.value })} className={cn(inputClass, 'flex-1 basis-60')} /><input aria-label="Caption" placeholder="Caption under the picture (optional)" value={b.caption ?? ''} maxLength={200} onChange={(e) => onChange({ ...b, caption: e.target.value })} className={cn(inputClass, 'flex-1 basis-60')} /><label className="flex items-center gap-2 text-xs text-menu">Width<input type="range" min={20} max={100} step={5} value={b.width} onChange={(e) => onChange({ ...b, width: Number(e.target.value) })} className="w-28 accent-[#5c8514]" /><span className="w-9 tabular-nums">{b.width}%</span></label></div></div>;
}
function VideoEdit({ block: b, onChange }: { block: Of<'video'>; onChange: (b: Of<'video'>) => void }) {
  const v = videoOf(b.url);
  return <div className="grid gap-3 sm:grid-cols-2" style={ui}><label className="space-y-1 text-xs text-menu">YouTube or Vimeo link<input type="url" value={b.url} aria-invalid={!!b.url && !v} placeholder="https://" onChange={(e) => onChange({ ...b, url: e.target.value.trim() })} className={inputClass} /></label><label className="space-y-1 text-xs text-menu">Title<input value={b.title} maxLength={200} onChange={(e) => onChange({ ...b, title: e.target.value })} className={inputClass} /></label><p className="text-xs text-muted-foreground sm:col-span-2">{v ? 'Your client presses play to load it. The PDF shows a link instead.' : 'Paste the address of the video.'}</p></div>;
}
function TableEdit({ block: b, onChange }: { block: Of<'table'>; onChange: (b: Of<'table'>) => void }) {
  const cols = b.rows[0]!.length, set = (r: number, c: number, t: string) => onChange({ ...b, rows: b.rows.map((row, y) => (y === r ? row.map((x, i) => (i === c ? t : x)) : row)) }), small = 'flex size-8 items-center justify-center rounded-lg text-menu hover:bg-well disabled:opacity-40';
  return <div className="space-y-3" style={ui}>
    <div className="overflow-x-auto p-1"><table className="!m-0 !min-w-max"><tbody>{b.rows.map((row, y) => <tr key={y}>{row.map((t, x) => <td key={x} className="!border-0 !p-0.5"><textarea aria-label={`Row ${y + 1}, column ${x + 1}`} rows={1} value={t} maxLength={1000} onChange={(e) => set(y, x, e.target.value)} className={cn(inputClass, 'field-sizing-content h-auto min-h-10 min-w-28 resize-none py-2', b.header && !y && 'bg-muted font-medium')} /></td>)}<td className="!w-8 !border-0 !p-0"><button type="button" className={small} disabled={b.rows.length === 1} aria-label={`Delete row ${y + 1}`} onClick={() => onChange({ ...b, rows: b.rows.filter((_, i) => i !== y) })}><TrashIcon size={15} /></button></td></tr>)}</tbody></table></div>
    <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant="outline" disabled={b.rows.length >= 100} onClick={() => onChange({ ...b, rows: [...b.rows, Array.from({ length: cols }, () => '')] })}><PlusIcon />Row</Button><Button type="button" size="sm" variant="outline" disabled={cols >= 8} onClick={() => onChange({ ...b, rows: b.rows.map((r) => [...r, '']) })}><PlusIcon />Column</Button><Button type="button" size="sm" variant="outline" disabled={cols <= 1} onClick={() => onChange({ ...b, rows: b.rows.map((r) => r.slice(0, -1)) })}><MinusIcon />Last column</Button><Switch checked={b.header} onChange={(e) => onChange({ ...b, header: e.target.checked })} className="ml-auto">First row is a heading</Switch></div>
  </div>;
}
function ColumnsEdit({ block: b, onChange, label, assets, custom }: { block: Of<'columns'>; onChange: (b: Of<'columns'>) => void; label: string; assets: Assets; custom: string[] }) {
  const pic = usePicture(assets), put = (c: number, col: Of<'columns'>['columns'][number]) => onChange({ ...b, columns: b.columns.map((x, i) => (i === c ? col : x)) });
  return <div className="space-y-3">{pic.field}<div className={cn('grid gap-4', b.columns.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2')}>{b.columns.map((col, c) => <div key={c} className="min-w-0 space-y-3 rounded-2xl border border-dashed p-3">
    {col.map((x, i) => <div key={x.id} className="group/cell relative">{x.type === 'text' ? <RichTextEdit minimal value={x.doc} label={`${label}, column ${c + 1}`} custom={custom} onChange={(doc: RichText) => put(c, col.map((y) => (y.id === x.id ? { ...x, doc } : y)))} /> : <ImageEdit block={x} assets={assets} onChange={(n) => put(c, col.map((y) => (y.id === x.id ? n : y)))} />}<button type="button" aria-label={`Delete part ${i + 1} of column ${c + 1}`} onClick={() => put(c, col.filter((y) => y !== x))} className="absolute -right-2 -top-2 rounded-lg border bg-panel p-1.5 text-menu opacity-0 transition-opacity duration-200 hover:text-foreground focus-visible:opacity-100 group-focus-within/cell:opacity-100 group-hover/cell:opacity-100"><TrashIcon size={14} /></button></div>)}
    <div className="flex gap-1" style={ui}><Button type="button" size="xs" variant="ghost" disabled={col.length >= 10} onClick={() => put(c, [...col, { id: crypto.randomUUID(), type: 'text', doc: plainDoc('') }])}><TextTIcon />Text</Button><Button type="button" size="xs" variant="ghost" disabled={col.length >= 10 || pic.busy} onClick={() => pic.choose((n) => put(c, [...col, n]))}><ImageIcon />Picture</Button></div></div>)}</div>
    <div className="flex gap-2" style={ui}>{b.columns.length === 2 ? <Button type="button" size="sm" variant="outline" onClick={() => onChange({ ...b, columns: [...b.columns, []] })}><PlusIcon />Third column</Button> : <Button type="button" size="sm" variant="outline" disabled={!!b.columns[2]!.length} onClick={() => onChange({ ...b, columns: b.columns.slice(0, 2) })}><MinusIcon />Third column</Button>}</div></div>;
}
