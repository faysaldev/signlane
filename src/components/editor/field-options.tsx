'use client';
import { answerProblem, type FieldInput, fieldName, type FieldOptions, FORMATS, type Format, formulaRefs, parseFormula } from '@/shared';
import { PlusIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const area = 'w-full rounded-lg border border-input px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50';
const pick = 'h-10 w-full rounded-lg border bg-white px-2 text-sm';
const nameOf = (f: FieldInput) => f.label || fieldName(f.type);
const lines = (s: string) => [...new Set(s.split('\n').map((x) => x.trim().slice(0, 200)).filter(Boolean))].slice(0, 100);

/** Settings that decide how a field behaves for the person who fills it in. */
export function FieldRules({ field: f, fields, set, addChoice }: { field: FieldInput; fields: FieldInput[]; set: (o: Partial<FieldOptions>) => void; addChoice: () => void }) {
  const o = f.options, [choices, setChoices] = useState((o.choices ?? []).join('\n'));
  const num = (id: string, label: string, key: 'min' | 'max' | 'maxLength' | 'decimals', more: { min?: number; max?: number } = {}) => (
    <div className="min-w-0 flex-1 space-y-1.5"><Label htmlFor={id}>{label}</Label><Input id={id} type="number" {...more} step={key === 'min' || key === 'max' ? 'any' : 1} placeholder={key === 'decimals' ? '2' : 'Any'} value={o[key] ?? ''} onChange={(e) => { const n = e.target.valueAsNumber; if (Number.isNaN(n)) return set({ [key]: undefined }); if ((more.min !== undefined && n < more.min) || (more.max !== undefined && n > more.max) || (key !== 'min' && key !== 'max' && !Number.isInteger(n))) return; set({ [key]: n }); }} /></div>
  );
  const numbers = [...new Set(fields.filter((x) => x.id !== f.id && (x.type === 'NUMBER' || x.type === 'FORMULA') && x.label.trim()).map((x) => x.label.trim()))];
  const others = fields.filter((x) => x.id !== f.id && x.type !== 'FORMULA' && !(f.type === 'RADIO' && x.type === 'RADIO' && x.options.group === o.group));
  const from = o.showIf && fields.find((x) => x.id === o.showIf!.fieldId);
  const canCompare = !!from && ['TEXT', 'NUMBER', 'DROPDOWN'].includes(from.type);
  const start = f.type === 'TEXT' || f.type === 'NUMBER' || f.type === 'DROPDOWN', wrong = o.prefill ? answerProblem(f, o.prefill) : null;
  return (
    <>
      {f.type === 'RADIO' && <><div className="space-y-1.5"><Label htmlFor="field-group">Question</Label><Input id="field-group" maxLength={60} value={o.group ?? ''} onChange={(e) => set({ group: e.target.value })} /></div><Button size="sm" variant="outline" className="w-full" onClick={addChoice}><PlusIcon />Add a choice</Button></>}
      {f.type === 'DROPDOWN' && <div className="space-y-1.5"><Label htmlFor="field-choices">Options, one per line</Label><textarea id="field-choices" rows={4} className={area} value={choices} onChange={(e) => { setChoices(e.target.value); set({ choices: lines(e.target.value) }); }} /></div>}
      {f.type === 'TEXT' && <div className="flex gap-2"><div className="min-w-0 flex-[1.4] space-y-1.5"><Label htmlFor="field-format">Must be</Label><select id="field-format" className={pick} value={o.format ?? ''} onChange={(e) => set({ format: (e.target.value || undefined) as Format | undefined })}><option value="">Any text</option>{(Object.keys(FORMATS) as Format[]).map((k) => <option key={k} value={k}>{FORMATS[k][0]}</option>)}</select></div>{num('field-max-length', 'Max length', 'maxLength', { min: 1, max: 1000 })}</div>}
      {f.type === 'NUMBER' && <div className="flex gap-2">{num('field-min', 'From', 'min')}{num('field-max', 'To', 'max')}{num('field-decimals', 'Decimals', 'decimals', { min: 0, max: 6 })}</div>}
      {f.type === 'FORMULA' && <Formula value={o.formula ?? ''} names={numbers} set={(formula) => set({ formula })}>{num('field-decimals', 'Decimals', 'decimals', { min: 0, max: 6 })}</Formula>}
      {start && <div className="space-y-1.5"><Label htmlFor="field-prefill">Starting value</Label>{f.type === 'DROPDOWN' ? <select id="field-prefill" className={pick} value={o.prefill ?? ''} onChange={(e) => set({ prefill: e.target.value || undefined })}><option value="">None</option>{o.choices?.map((c) => <option key={c}>{c}</option>)}</select> : <Input id="field-prefill" maxLength={1000} aria-invalid={!!wrong} value={o.prefill ?? ''} onChange={(e) => set({ prefill: e.target.value || undefined })} />}{wrong && <p className="text-xs text-destructive">{wrong}</p>}
        {(o.prefill || o.readOnly) && <label className="flex items-center gap-2 pt-1 text-sm"><input type="checkbox" className="size-4 accent-[#5c8514]" checked={!!o.readOnly} onChange={(e) => set({ readOnly: e.target.checked || undefined })} />Signer cannot change it</label>}</div>}
      {others.length > 0 && <div className="space-y-1.5"><Label htmlFor="field-show">Show this field</Label>
        <select id="field-show" className={pick} value={o.showIf?.fieldId ?? ''} onChange={(e) => set({ showIf: e.target.value ? { fieldId: e.target.value, op: 'filled' } : undefined })}><option value="">Always</option>{others.map((x) => <option key={x.id} value={x.id}>If “{x.type === 'RADIO' ? `${x.options.group}: ${nameOf(x)}` : nameOf(x)}”, page {x.page}</option>)}</select>
        {o.showIf && <select aria-label="Condition" className={pick} value={o.showIf.op} onChange={(e) => set({ showIf: { fieldId: o.showIf!.fieldId, op: e.target.value as 'filled' } })}><option value="filled">{from && (from.type === 'CHECKBOX' || from.type === 'RADIO') ? 'is chosen' : 'is filled in'}</option><option value="empty">{from && (from.type === 'CHECKBOX' || from.type === 'RADIO') ? 'is not chosen' : 'is empty'}</option>{canCompare && <option value="equals">is exactly</option>}</select>}
        {o.showIf?.op === 'equals' && (from?.type === 'DROPDOWN' ? <select aria-label="Value to match" className={pick} value={o.showIf.value ?? ''} onChange={(e) => set({ showIf: { ...o.showIf!, value: e.target.value } })}><option value="" disabled>Choose an option</option>{from.options.choices?.map((c) => <option key={c}>{c}</option>)}</select> : <Input aria-label="Value to match" maxLength={200} value={o.showIf.value ?? ''} onChange={(e) => set({ showIf: { ...o.showIf!, value: e.target.value } })} />)}
      </div>}
    </>
  );
}
function Formula({ value, names, set, children }: { value: string; names: string[]; set: (v: string) => void; children: React.ReactNode }) {
  let problem = '';
  if (value.trim()) try { formulaRefs(parseFormula(value)); } catch (e) { problem = (e as Error).message; }
  return (
    <>
      <div className="space-y-1.5"><Label htmlFor="field-formula">Formula</Label><textarea id="field-formula" rows={2} maxLength={500} aria-invalid={!!problem} aria-describedby="formula-note" className={area} placeholder="[Price] * [Quantity]" value={value} onChange={(e) => set(e.target.value)} />
        <p id="formula-note" className={problem ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>{problem || 'Put field names in [brackets]. SUM, MIN, MAX and ROUND work too.'}</p>
        {names.length > 0 && <div className="flex flex-wrap gap-1.5">{names.map((n) => <button key={n} type="button" onClick={() => set(`${value}${value && !value.endsWith(' ') ? ' ' : ''}[${n}]`)} className="max-w-full truncate rounded-md bg-segment px-2 py-1 text-xs hover:bg-well">{n}</button>)}</div>}</div>
      {children}
    </>
  );
}
