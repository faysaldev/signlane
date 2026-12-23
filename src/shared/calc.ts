import type { Currency, Selection } from './money';
import { CURRENCIES, money, totals } from './money';
import type { Block, ProposalContent } from './proposals';

/** A small calculator for proposals. Formulas are only numbers, + - * / and brackets, so nothing can be run through them. */
export const CALC_WORDS = ['PRICE', 'MONTHLY', 'YEARLY'] as const;
export const calcLetter = (i: number) => 'ABCDEF'[i]!;
type Token = { n: number } | { name: string } | { op: string };
function read(text: string): Token[] | null {
  const out: Token[] = [], src = text.replace(/[×x](?![a-z])/gi, '*').replace(/÷/g, '/').replace(/−/g, '-'), re = /\s*(?:(\d{1,9}(?:\.\d{1,4})?)|([A-Za-z]+)|([-+*/()]))/y;
  let at = 0;
  while (at < src.length) {
    if (!src.slice(at).trim()) break;
    re.lastIndex = at; const m = re.exec(src);
    if (!m) return null;
    out.push(m[1] ? { n: Number(m[1]) } : m[2] ? { name: m[2].toUpperCase() } : { op: m[3]! });
    at = re.lastIndex;
  }
  return out;
}
/** Works a formula out. Returns null when it is not a formula, or when it divides by zero. */
export function runFormula(text: string, values: Record<string, number>): number | null {
  const t = read(text);
  if (!t?.length) return null;
  let i = 0, depth = 0;
  const op = (...any: string[]) => { const x = t[i]; return x && 'op' in x && any.includes(x.op) ? (i++, x.op) : null; };
  const one = (): number => {
    if (++depth > 50) throw new Error('too deep');
    try {
      if (op('-')) return -one();
      if (op('(')) { const v = sum(); if (!op(')')) throw new Error('bracket'); return v; }
      const x = t[i++];
      if (!x || 'op' in x) throw new Error('number');
      if ('n' in x) return x.n;
      if (!Object.hasOwn(values, x.name)) throw new Error('name');
      return values[x.name]!;
    } finally { depth--; }
  };
  const product = (): number => { let v = one(); for (let o = op('*', '/'); o; o = op('*', '/')) { const w = one(); v = o === '*' ? v * w : v / w; } return v; };
  const sum = (): number => { let v = product(); for (let o = op('+', '-'); o; o = op('+', '-')) { const w = product(); v = o === '+' ? v + w : v - w; } return v; };
  try { const v = sum(); return i === t.length && Number.isFinite(v) ? v : null; } catch { return null; }
}
/** Whether a formula can be read at all, with this many numbers to fill in. */
export function formulaProblem(text: string, inputs: number): string | null {
  if (!text.trim()) return 'Write how to work this out, such as A * B';
  const t = read(text), known = new Set<string>([...Array.from({ length: inputs }, (_, i) => calcLetter(i)), ...CALC_WORDS]);
  const strange = t?.find((x) => 'name' in x && !known.has(x.name));
  if (strange) return `“${(strange as { name: string }).name}” is not one of the numbers above`;
  // Odd values make a division by zero very unlikely, so what is left is a real mistake.
  const values = Object.fromEntries([...known].map((k, i) => [k, 1.37 + i * 2.11]));
  return t && runFormula(text, values) !== null ? null : 'We cannot read this. Use letters, numbers, + - * / and brackets';
}
export type CalculatorBlock = Extract<Block, { type: 'calculator' }>;
export type CalcPrices = Record<(typeof CALC_WORDS)[number], number>;
export function calcPrices(c: Pick<ProposalContent, 'blocks' | 'currency'>, picked?: Selection): CalcPrices {
  const t = totals(c.blocks.filter((b) => b.type === 'pricing'), picked), unit = 10 ** CURRENCIES[c.currency];
  return { PRICE: t.once.total / unit, MONTHLY: t.month.total / unit, YEARLY: t.year.total / unit };
}
/** The page and the PDF both call this, so they always say the same. `filled` are the numbers a reader tried, in hundredths. */
export function calculate(b: CalculatorBlock, prices: CalcPrices, currency: Currency, filled: Record<string, number> = {}): { label: string; value: string }[] {
  const values = { ...prices, ...Object.fromEntries(b.inputs.map((x, i) => [calcLetter(i), (filled[x.id] ?? x.value) / 100])) };
  return b.results.map((r) => {
    const v = runFormula(r.formula, values), d = CURRENCIES[currency];
    if (v === null || Math.abs(v) > 1e12) return { label: r.label, value: 'Not possible' };
    return { label: r.label, value: r.show === 'money' ? money(Math.round(v * 10 ** d) || 0, currency) : `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(Math.round(v * 10) / 10 || 0)}${r.show === 'percent' ? '%' : ''}` };
  });
}
