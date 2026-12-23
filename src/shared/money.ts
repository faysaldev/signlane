import { z } from 'zod';

/** Every amount is a whole number of the currency's smallest unit, such as cents. Nothing is ever stored with a decimal point. */
export const CURRENCIES = { USD: 2, EUR: 2, GBP: 2, CAD: 2, AUD: 2, CHF: 2, INR: 2, PKR: 2, AED: 2, JPY: 0 } as const;
export type Currency = keyof typeof CURRENCIES;
export const currency = z.enum(Object.keys(CURRENCIES) as [Currency, ...Currency[]]);
export const MAX_AMOUNT = 1_000_000_000_000;
export function money(amount: number, code: Currency): string {
  const d = CURRENCIES[code];
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: code, minimumFractionDigits: d, maximumFractionDigits: d }).format(amount / 10 ** d);
}
/** Reads what someone typed, such as "1,250.50". Returns null when it is not an amount. */
export function parseMoney(text: string, code: Currency): number | null {
  const d = CURRENCIES[code], m = /^(\d{1,12})(?:\.(\d+))?$/.exec(text.replace(/[\s,]/g, ''));
  if (!m || (m[2] ?? '').length > d) return null;
  return Number(m[1]! + (m[2] ?? '').padEnd(d, '0'));
}
export const moneyInput = (amount: number, code: Currency) => { const d = CURRENCIES[code]; return (amount / 10 ** d).toFixed(d); };

/** a × b ÷ c, rounded half up, without floating point. */
const share = (a: number, b: number, c: number) => Number((BigInt(a) * BigInt(b) * 2n + BigInt(c)) / (2n * BigInt(c)));

const amount = z.number().int().min(0).max(10_000_000_000, 'This price is too high');
const bps = z.number().int().min(0).max(10_000, 'Use at most 100%');
/** Quantities are whole hundredths, so 1.5 hours is 150. */
const quantity = z.number().int().min(0).max(10_000_000, 'This quantity is too high');
export const recurrence = z.enum(['once', 'month', 'year']);
export type Recurrence = z.infer<typeof recurrence>;
export const tiers = z.array(z.strictObject({ from: quantity.min(1), price: amount })).max(20).refine((t) => t.every((x, i) => !i || x.from > t[i - 1]!.from), 'Put the quantities in rising order');
const short = (max: number) => z.string().trim().max(max);
export const priceItem = z.strictObject({
  id: z.uuid(), productId: z.uuid().nullable().default(null),
  name: short(200), description: short(1000).default(''), unit: short(30).default(''),
  price: amount, quantity: quantity.min(1, 'Enter a quantity'),
  /** What it normally costs. The server fills this in from the catalogue. */
  listPrice: amount.nullable().default(null), tiers: tiers.default([]),
  discount: bps.default(0), tax: bps.default(0), every: recurrence.default('once'),
  /** Optional items can be left out by the client. Items with the same choice are alternatives: exactly one is taken. */
  optional: z.boolean().default(false), choice: short(60).default(''), on: z.boolean().default(true),
  editable: z.boolean().default(false), min: quantity.default(1), max: quantity.default(10_000_000),
}).superRefine((i, ctx) => {
  if (i.optional && i.choice) ctx.addIssue({ code: 'custom', message: 'An item is either optional or a choice', path: ['choice'] });
  if (i.editable && (i.min > i.max || i.quantity < i.min || i.quantity > i.max)) ctx.addIssue({ code: 'custom', message: 'The quantity has to be between the lowest and highest', path: ['quantity'] });
});
export type PriceItem = z.infer<typeof priceItem>;
export const selection = z.record(z.uuid(), z.strictObject({ on: z.boolean(), quantity: quantity.min(1) }));
export type Selection = z.infer<typeof selection>;

export interface Line { id: string; on: boolean; quantity: number; price: number; net: number; tax: number }
export interface Sums { subtotal: number; discount: number; tax: number; total: number }
export interface Totals extends Record<Recurrence, Sums> { lines: Line[] }
export interface PriceTable { items: PriceItem[]; discount: number }

/** Volume prices apply only while the price is the catalogue's own. */
export function unitPrice(i: Pick<PriceItem, 'price' | 'listPrice' | 'tiers'>, q: number): number {
  if (!i.tiers.length || i.listPrice === null || i.price !== i.listPrice) return i.price;
  return i.tiers.findLast((t) => q >= t.from)?.price ?? i.price;
}
export const defaultSelection = (tables: PriceTable[]): Selection => Object.fromEntries(tables.flatMap((t) => t.items.map((i) => [i.id, { on: isOn(t.items, i), quantity: i.quantity }])));
const isOn = (all: PriceItem[], i: PriceItem) => (i.choice ? all.filter((x) => x.choice === i.choice).find((x) => x.on)?.id === i.id || (!all.some((x) => x.choice === i.choice && x.on) && all.find((x) => x.choice === i.choice)?.id === i.id) : !i.optional || i.on);

/** The one place where totals are worked out. The server, the client's page and the PDF all use it. */
export function totals(tables: PriceTable[], picked: Selection = defaultSelection(tables)): Totals {
  const zero = (): Sums => ({ subtotal: 0, discount: 0, tax: 0, total: 0 }), t: Totals = { once: zero(), month: zero(), year: zero(), lines: [] };
  for (const table of tables) for (const i of table.items) {
    const p = picked[i.id], on = p?.on ?? true, q = p?.quantity ?? i.quantity, price = unitPrice(i, q);
    const gross = share(price, q, 100), own = share(gross, i.discount, 10_000), rest = gross - own, net = rest - share(rest, table.discount, 10_000), tax = share(net, i.tax, 10_000);
    t.lines.push({ id: i.id, on, quantity: q, price, net: rest, tax });
    if (!on) continue;
    const s = t[i.every];
    s.subtotal += gross; s.discount += gross - net; s.tax += tax; s.total += net + tax;
  }
  if ([t.once, t.month, t.year].some((s) => s.total > MAX_AMOUNT || s.subtotal > MAX_AMOUNT)) throw new RangeError('The total is too high.');
  return t;
}
export interface InvoiceLine { text: string; amount: number }
/** What was agreed, as lines for an invoice. They add up to exactly the totals that were signed. A repeating price counts once, for its first period. */
export function invoiceLines(tables: PriceTable[], picked: Selection): InvoiceLine[] {
  const by = new Map(totals(tables, picked).lines.map((l) => [l.id, l])), out: InvoiceLine[] = [], tax = new Map<number, number>();
  for (const table of tables) for (const i of table.items) {
    const l = by.get(i.id)!;
    if (!l.on) continue;
    const off = [i.discount && `${percent(i.discount)} off`, table.discount && `${percent(table.discount)} off everything`].filter(Boolean).join(', ');
    out.push({ text: `${i.name}, ${qty(l.quantity)}${i.unit ? ` ${i.unit}` : ''}${i.every === 'once' ? '' : `, first ${i.every}`}${off ? ` (${off})` : ''}`, amount: l.net - share(l.net, table.discount, 10_000) });
    if (l.tax) tax.set(i.tax, (tax.get(i.tax) ?? 0) + l.tax);
  }
  for (const [rate, amount] of tax) out.push({ text: `Tax ${percent(rate)}`, amount });
  return out;
}
/** Says what is wrong with a client's choices, or null. */
export function selectionProblem(tables: PriceTable[], picked: Selection): string | null {
  const items = tables.flatMap((t) => t.items), known = new Set(items.map((i) => i.id));
  if (Object.keys(picked).some((id) => !known.has(id)) || items.some((i) => !picked[i.id])) return 'Your choices do not match this proposal. Reload the page.';
  for (const t of tables) {
    for (const i of t.items) {
      const p = picked[i.id]!;
      if (!p.on && !i.optional && !i.choice) return `${i.name} is part of this proposal and cannot be left out.`;
      if (p.quantity !== i.quantity && !i.editable) return `The quantity of ${i.name} cannot be changed.`;
      if (i.editable && (p.quantity < i.min || p.quantity > i.max)) return `Choose between ${qty(i.min)} and ${qty(i.max)} for ${i.name}.`;
    }
    for (const c of new Set(t.items.map((i) => i.choice).filter(Boolean))) if (t.items.filter((i) => i.choice === c && picked[i.id]!.on).length !== 1) return `Choose one option for ${c}.`;
  }
  return null;
}
export const qty = (hundredths: number) => String(hundredths / 100);
export const percent = (b: number) => `${b / 100}%`;

/**
 * What approval rules look at: the most a client could agree to, and the biggest discount on any line.
 * Optional items and higher quantities count too, so nothing slips past a limit by being switched off at first.
 */
export function exposure(tables: PriceTable[]): { value: number; discount: number } {
  const all: Selection = Object.fromEntries(tables.flatMap((t) => t.items.map((i) => [i.id, { on: true, quantity: i.editable ? i.max : i.quantity }])));
  const capped = tables.map((t) => ({ ...t, items: t.items.map((i) => ({ ...i, max: Math.min(i.max, 10_000_000) })) }));
  let value: number;
  try { const s = totals(capped, all); value = s.once.total + s.month.total * 12 + s.year.total; } catch { value = MAX_AMOUNT; }
  let discount = 0;
  for (const t of tables) for (const i of t.items) {
    // Worked out as an exact fraction and rounded up, so 20.01% never passes for 20% on a small price.
    const normal = Math.max(i.listPrice ?? i.price, i.price);
    if (normal > 0) discount = Math.max(discount, 10_000 - Number((BigInt(i.price) * BigInt(10_000 - i.discount) * BigInt(10_000 - t.discount)) / (BigInt(normal) * 10_000n)));
  }
  return { value, discount };
}

export const paymentTerms = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('NONE') }),
  z.strictObject({ kind: z.literal('FULL') }),
  z.strictObject({ kind: z.literal('DEPOSIT'), share: bps.min(100, 'Use at least 1%').max(9900, 'Use at most 99%'), days: z.number().int().min(1).max(365) }),
  z.strictObject({ kind: z.literal('INSTALMENTS'), count: z.number().int().min(2).max(24) }),
]);
export type PaymentTerms = z.infer<typeof paymentTerms>;
export interface PlannedPayment { kind: 'ONE_OFF' | 'SUBSCRIPTION'; label: string; amount: number; dueAt: Date; interval: 'month' | 'year' | null }
/** The same day in a later month, or that month's last day. */
export function addMonths(d: Date, n: number): Date { const x = new Date(d), day = x.getUTCDate(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n); x.setUTCDate(Math.min(day, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate())); return x; }
/** Splits what was agreed into payments. The parts always add up to the total. */
export function planPayments(t: Totals, terms: PaymentTerms, now: Date): PlannedPayment[] {
  if (terms.kind === 'NONE') return [];
  const total = t.once.total, out: PlannedPayment[] = [], add = (label: string, a: number, dueAt = now) => { if (a > 0) out.push({ kind: 'ONE_OFF', label, amount: a, dueAt, interval: null }); };
  if (terms.kind === 'FULL') add('Payment', total);
  else if (terms.kind === 'DEPOSIT') { const first = share(total, terms.share, 10_000); add('Deposit', first); add('Remaining amount', total - first, new Date(now.getTime() + terms.days * 86_400_000)); }
  else { const each = Math.floor(total / terms.count); for (let i = 0; i < terms.count; i++) add(`Instalment ${i + 1} of ${terms.count}`, i ? each : total - each * (terms.count - 1), addMonths(now, i)); }
  for (const every of ['month', 'year'] as const) if (t[every].total > 0) out.push({ kind: 'SUBSCRIPTION', label: every === 'month' ? 'Monthly payment' : 'Yearly payment', amount: t[every].total, dueAt: now, interval: every });
  return out;
}
export function describeTerms(t: PaymentTerms): string {
  return t.kind === 'NONE' ? '' : t.kind === 'FULL' ? 'Payment is due when you accept.' : t.kind === 'DEPOSIT' ? `A deposit of ${percent(t.share)} is due when you accept, and the rest ${t.days} days later.` : `Paid in ${t.count} monthly instalments. The first is due when you accept.`;
}
