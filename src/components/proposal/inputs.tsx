'use client';
import { type Currency, moneyInput, parseMoney } from '@/shared';
import { cn } from 'cn';
import { type ComponentProps, useState } from 'react';

const base = 'h-10 w-full min-w-0 rounded-lg border border-input bg-panel px-3 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:opacity-60';
export const inputClass = base;
type Rest = Omit<ComponentProps<'input'>, 'value' | 'onChange'>;
/** Keeps what was typed until it is a real number, so "1." or an empty box never becomes a wrong price. */
function Parsed({ value, show, read, onValue, onBlur, className, ...rest }: Rest & { value: number | null; show: (n: number) => string; read: (t: string) => number | null; onValue: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null), shown = text ?? (value === null ? '' : show(value)), bad = text !== null && read(text) === null;
  return <input inputMode="decimal" autoComplete="off" {...rest} value={shown} aria-invalid={bad || rest['aria-invalid'] || undefined} className={cn(base, 'text-right tabular-nums', className)} onChange={(e) => { setText(e.target.value); const n = read(e.target.value); if (n !== null) onValue(n); }} onBlur={(e) => { setText(null); onBlur?.(e); }} />;
}
export const MoneyInput = ({ currency, ...p }: Rest & { value: number | null; currency: Currency; onValue: (n: number) => void }) => <Parsed {...p} show={(n) => moneyInput(n, currency)} read={(t) => parseMoney(t, currency)} />;
/** Quantities and percentages are whole hundredths. */
export const HundredthsInput = ({ min = 0, max = 10_000_000, ...p }: Omit<Rest, 'min' | 'max'> & { value: number | null; min?: number; max?: number; onValue: (n: number) => void }) =>
  <Parsed {...p} show={(n) => String(n / 100)} read={(t) => { const m = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(t.trim()), n = m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : NaN; return n >= min && n <= max ? n : null; }} />;
export const WholeInput = ({ min = 0, max = 999, ...p }: Omit<Rest, 'min' | 'max'> & { value: number | null; min?: number; max?: number; onValue: (n: number) => void }) =>
  <Parsed {...p} inputMode="numeric" show={String} read={(t) => { const n = /^\d{1,6}$/.test(t.trim()) ? Number(t) : NaN; return n >= min && n <= max ? n : null; }} />;
