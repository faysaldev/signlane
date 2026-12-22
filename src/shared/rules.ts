import { type FieldInput, fieldType, type FieldType } from './schemas';

/** Everything about how fields behave: formulas, conditions and checks. The browser uses it to help; the server uses it to decide. */
export type Answer = { value: string | null; signatureId: string | null; fileId?: string | null };
export type RuleField = Pick<FieldInput, 'id' | 'type' | 'label' | 'required' | 'recipientId' | 'options'>;
export type Condition = { op: 'filled' | 'empty' | 'equals'; value?: string };

export const isImageField = (t: FieldType) => t === 'SIGNATURE' || t === 'INITIALS' || t === 'STAMP' || t === 'DRAWING';
export const isAnswered = (f: Pick<FieldInput, 'type'>, a: Answer | undefined): boolean =>
  !!a && (isImageField(f.type) ? !!a.signatureId : f.type === 'ATTACHMENT' ? !!a.fileId : !!a.value?.trim());

// Formulas: + - * / ( ) numbers, [Label of a number field], SUM MIN MAX ROUND
type Node = { t: 'num'; v: number } | { t: 'ref'; label: string } | { t: 'neg'; a: Node } | { t: 'op'; op: string; a: Node; b: Node } | { t: 'fn'; name: string; args: Node[] };
const FUNCTIONS: Record<string, (n: number[]) => number> = {
  SUM: (n) => n.reduce((a, b) => a + b, 0), MIN: (n) => Math.min(...n), MAX: (n) => Math.max(...n), ROUND: (n) => roundTo(n[0]!, n[1] ?? 0),
};
export class FormulaError extends Error {}
export function parseFormula(text: string): Node {
  const tokens = [...text.matchAll(/\s*(?:(\d+(?:\.\d+)?|\.\d+)|\[([^\]]+)\]|([A-Za-z]+)|([-+*/(),])|(\S))/g)];
  let i = 0, depth = 0;
  const symbol = () => tokens[i]?.[4];
  const need = (s: string) => { if (symbol() !== s) throw new FormulaError(`Expected ${s} in the formula`); i++; };
  function sum(): Node { let a = product(); for (let op = symbol(); op === '+' || op === '-'; op = symbol()) { i++; a = { t: 'op', op, a, b: product() }; } return a; }
  function product(): Node { let a = unary(); for (let op = symbol(); op === '*' || op === '/'; op = symbol()) { i++; a = { t: 'op', op, a, b: unary() }; } return a; }
  function unary(): Node {
    if (++depth > 200) throw new FormulaError('This formula is too long');
    try {
      if (symbol() === '-') { i++; return { t: 'neg', a: unary() }; }
      const m = tokens[i];
      if (!m) throw new FormulaError('The formula ends too early');
      if (m[1]) { i++; return { t: 'num', v: Number(m[1]) }; }
      if (m[2]) { i++; return { t: 'ref', label: m[2].trim() }; }
      if (m[3]) {
        const name = m[3].toUpperCase();
        if (!Object.hasOwn(FUNCTIONS, name)) throw new FormulaError(`Unknown word "${m[3]}". Put field names in [brackets]`);
        i++; need('(');
        const args = [sum()];
        while (symbol() === ',') { i++; args.push(sum()); }
        need(')');
        if (name === 'ROUND' && args.length > 2) throw new FormulaError('ROUND takes a number and how many decimals');
        return { t: 'fn', name, args };
      }
      if (m[4] === '(') { i++; const a = sum(); need(')'); return a; }
      throw new FormulaError(`Unexpected "${m[0].trim()}" in the formula`);
    } finally { depth--; }
  }
  const node = sum();
  if (i < tokens.length) throw new FormulaError(`Unexpected "${tokens[i]![0].trim()}" in the formula`);
  return node;
}
export function formulaRefs(node: Node): string[] {
  switch (node.t) {
    case 'num': return [];
    case 'ref': return [node.label];
    case 'neg': return formulaRefs(node.a);
    case 'op': return [...formulaRefs(node.a), ...formulaRefs(node.b)];
    case 'fn': return node.args.flatMap(formulaRefs);
  }
}
function run(node: Node, get: (label: string) => number): number {
  switch (node.t) {
    case 'num': return node.v;
    case 'ref': return get(node.label);
    case 'neg': return -run(node.a, get);
    case 'op': { const a = run(node.a, get), b = run(node.b, get); return node.op === '+' ? a + b : node.op === '-' ? a - b : node.op === '*' ? a * b : a / b; }
    case 'fn': return FUNCTIONS[node.name]!(node.args.map((n) => run(n, get)));
  }
}
/** Rounds halves away from zero, as people expect: 1.005 becomes 1.01. */
export function roundTo(n: number, decimals: number): number {
  const d = Math.max(0, Math.min(6, Math.round(decimals)));
  if (!Number.isFinite(n) || Math.abs(n) >= 1e15) return n;
  const shifted = Number(Math.abs(n).toPrecision(15) + `e${d}`);
  return Math.sign(n) * Number(`${Math.round(Number.isFinite(shifted) ? shifted : Math.abs(n) * 10 ** d)}e-${d}`);
}
const label = (s: string) => s.trim().toLowerCase();

export interface Resolved { visible: boolean; value: string | null }
/** Works out which fields show and what every formula comes to. Answers to formula fields are ignored. */
export function resolveFields(fields: RuleField[], answerOf: (id: string) => Answer | undefined): Map<string, Resolved> {
  const byId = new Map(fields.map((f) => [f.id, f]));
  const numbers = new Map(fields.filter((f) => f.type === 'NUMBER' || f.type === 'FORMULA').map((f) => [label(f.label), f]));
  const done = new Map<string, Resolved>(), busy = new Set<string>();
  function resolve(f: RuleField): Resolved {
    const known = done.get(f.id);
    if (known) return known;
    if (busy.has(f.id)) return { visible: false, value: null }; // a loop; checkRules reports it
    busy.add(f.id);
    const { showIf } = f.options, from = showIf && byId.get(showIf.fieldId);
    const visible = !showIf || (!!from && meets(showIf, from, resolve(from), answerOf(from.id)));
    let value = visible ? (f.options.readOnly ? (f.options.prefill ?? null) : (answerOf(f.id)?.value ?? null)) : null;
    if (f.type === 'FORMULA') {
      value = null;
      if (visible) try {
        const n = run(parseFormula(f.options.formula ?? ''), (l) => { const r = numbers.get(label(l)); return r ? Number(resolve(r).value ?? 0) || 0 : 0; });
        value = Number.isFinite(n) && Math.abs(n) < 1e15 ? roundTo(n, f.options.decimals ?? 2).toFixed(f.options.decimals ?? 2) : null;
      } catch { /* checkRules reports it */ }
    }
    busy.delete(f.id);
    const r = { visible, value };
    done.set(f.id, r);
    return r;
  }
  for (const f of fields) resolve(f);
  return done;
}
function meets(c: Condition, f: RuleField, r: Resolved, a: Answer | undefined): boolean {
  const filled = r.visible && isAnswered(f, { signatureId: a?.signatureId ?? null, fileId: a?.fileId, value: r.value });
  return c.op === 'filled' ? filled : c.op === 'empty' ? !filled : filled && sameValue(r.value, c.value);
}
export function sameValue(a: string | null | undefined, b: string | undefined): boolean {
  const x = (a ?? '').trim().toLowerCase(), y = (b ?? '').trim().toLowerCase();
  return x === y || (x !== '' && y !== '' && Number(x) === Number(y));
}

export const FORMATS = {
  EMAIL: ['Email address', /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/, 'Enter an email address, like name@example.com'],
  PHONE: ['Phone number', /^\+?[\d ().-]{7,20}$/, 'Enter a phone number'],
  ZIP: ['US ZIP code', /^\d{5}(-\d{4})?$/, 'Enter a ZIP code, like 94107'],
  DIGITS: ['Digits only', /^\d+$/, 'Use digits only'],
  LETTERS: ['Letters only', /^[\p{L}\p{M} '’.-]+$/u, 'Use letters only'],
} as const satisfies Record<string, readonly [string, RegExp, string]>;
export type Format = keyof typeof FORMATS;

/** What is wrong with a typed answer, or null when it is fine. Empty answers are handled by "required". */
export function answerProblem(f: Pick<FieldInput, 'type' | 'options' | 'label'>, value: string): string | null {
  const o = f.options;
  switch (f.type) {
    case 'TEXT':
      if (o.maxLength && [...value].length > o.maxLength) return `Use at most ${o.maxLength} characters`;
      return o.format && !FORMATS[o.format][1].test(value) ? FORMATS[o.format][2] : null;
    case 'NUMBER': {
      if (!/^-?\d{1,12}(\.\d{1,6})?$/.test(value)) return 'Enter a number, like 1250.50';
      const n = Number(value), d = o.decimals ?? 2;
      if ((value.split('.')[1] ?? '').length > d) return d ? `Use at most ${d} decimals` : 'Use a whole number';
      if (o.min !== undefined && n < o.min) return `Enter ${o.min} or more`;
      if (o.max !== undefined && n > o.max) return `Enter ${o.max} or less`;
      return null;
    }
    case 'DROPDOWN': return o.choices?.includes(value) ? null : 'Choose one of the options';
    case 'CHECKBOX': case 'RADIO': return value === 'true' ? null : 'This is either chosen or empty';
    default: return null;
  }
}

export interface Owner { id: string; name: string; step: number }
/** Problems the sender has to fix before sending. `owners` is null while building a document for yourself. */
export function checkRules(fields: RuleField[], owners: Owner[]): { fieldId: string; message: string }[] {
  const out: { fieldId: string; message: string }[] = [], owner = new Map(owners.map((o) => [o.id, o])), byId = new Map(fields.map((f) => [f.id, f]));
  const uses = new Map<string, string[]>();
  /** A field may only depend on what its own person, or someone in an earlier step, has filled. Otherwise it could change after signing. */
  const lateFor = (f: RuleField, on: RuleField) => f.recipientId !== on.recipientId && (owner.get(on.recipientId ?? '')?.step ?? Infinity) >= (owner.get(f.recipientId ?? '')?.step ?? 0);
  for (const f of fields) {
    const name = f.label || fieldName(f.type), bad = (message: string) => out.push({ fieldId: f.id, message }), o = f.options, on: RuleField[] = [];
    if (f.type === 'DROPDOWN' && !o.choices?.length) bad(`${name} needs at least one option`);
    if (f.type === 'RADIO') {
      const peers = fields.filter((x) => x.type === 'RADIO' && x.options.group === o.group);
      if (peers.length < 2) bad(`${o.group || name} needs at least two choices`);
      if (peers.some((x) => x.recipientId !== f.recipientId)) bad(`All choices in ${o.group || name} must belong to one person`);
    }
    if (f.type === 'FORMULA') {
      try {
        for (const ref of new Set(formulaRefs(parseFormula(o.formula ?? '')).map(label))) {
          const hits = fields.filter((x) => (x.type === 'NUMBER' || x.type === 'FORMULA') && label(x.label) === ref);
          if (hits.length === 1) on.push(hits[0]!); else bad(hits.length ? `${name} uses [${ref}], but several fields have that name` : `${name} uses [${ref}], but no number field has that name`);
        }
      } catch (e) { bad(`${name}: ${o.formula ? (e as Error).message : 'write a formula'}`); }
    }
    if (o.showIf) { const from = byId.get(o.showIf.fieldId); if (from && from.id !== f.id) on.push(from); else bad(`${name} depends on a field that was removed`); }
    if (o.readOnly && f.required && !o.prefill && f.type !== 'FORMULA') bad(`${name} cannot be changed by the signer, so it needs a value`);
    if (o.prefill && !(f.type === 'TEXT' || f.type === 'NUMBER' || f.type === 'DROPDOWN')) bad(`${name} cannot have a starting value`);
    else if (o.prefill) { const p = answerProblem(f, o.prefill); if (p) bad(`${name}, starting value: ${p}`); }
    for (const x of on) if (lateFor(f, x)) bad(`${name} depends on ${x.label || fieldName(x.type)}, which is filled in later by someone else`);
    uses.set(f.id, on.map((x) => x.id));
  }
  const state = new Map<string, 1 | 2>();
  const loops = (id: string): boolean => { if (state.get(id) === 1) return true; if (state.get(id) === 2) return false; state.set(id, 1); const r = (uses.get(id) ?? []).some(loops); state.set(id, 2); return r; };
  for (const f of fields) if (loops(f.id)) { out.push({ fieldId: f.id, message: `${f.label || fieldName(f.type)} depends on itself` }); break; }
  return out;
}

/** Required fields without a good answer. Radio buttons count once per group. */
export function missingFields(fields: RuleField[], answerOf: (id: string) => Answer | undefined): RuleField[] {
  const all = resolveFields(fields, answerOf);
  const chosen = new Set(fields.flatMap((f) => (f.type === 'RADIO' && all.get(f.id)!.visible && answerOf(f.id)?.value === 'true' ? [f.options.group] : [])));
  const seen = new Set<string | undefined>();
  return fields.filter((f) => {
    if (!f.required || f.type === 'FORMULA' || !all.get(f.id)!.visible) return false;
    if (f.type === 'RADIO') { if (chosen.has(f.options.group) || seen.has(f.options.group)) return false; seen.add(f.options.group); return true; }
    return !isAnswered(f, { signatureId: null, ...answerOf(f.id), value: all.get(f.id)!.value });
  });
}
const NAMES: Record<FieldType, string> = { SIGNATURE: 'Signature', INITIALS: 'Initials', DATE: 'Date', TEXT: 'Text', CHECKBOX: 'Checkbox', DROPDOWN: 'Dropdown', RADIO: 'Radio button', NUMBER: 'Number', FORMULA: 'Formula', ATTACHMENT: 'Attachment', STAMP: 'Stamp', DRAWING: 'Drawing' };
export const fieldName = (t: FieldType) => NAMES[t];
export const FIELD_TYPES = fieldType.options;
/** 1234.5 becomes 1,234.50 */
export function formatNumber(value: string, decimals?: number): string {
  const [int, frac] = (decimals === undefined ? value : Number(value).toFixed(decimals)).split('.');
  return int!.replace(/\B(?=(\d{3})+$)/g, ',') + (frac ? `.${frac}` : '');
}
