import { z } from 'zod';
import type { BrandDto } from './envelopes';
import type { PageInfo } from './schemas';

/** A contract both sides work on. It is a list of clauses, and every suggestion is about one of them, so two people never overwrite each other. */
export const CLAUSE_STYLES = { h1: 'Title', h2: 'Heading', p: 'Paragraph', li: 'List item' } as const;
export type ClauseStyle = keyof typeof CLAUSE_STYLES;
const style = z.enum(['h1', 'h2', 'p', 'li']), text = z.string().max(10_000), id = z.uuid();
/** `at` is the paragraph of the Word file it came from. */
export const clause = z.strictObject({ id, style, text, at: z.number().int().min(0).optional() });
export type Clause = z.infer<typeof clause>;
export const MAX_CLAUSES = 3000;
export const clauses = z.array(clause).max(MAX_CLAUSES);

/** Plain text with a few marks, for writing or pasting a whole contract at once: # title, ## heading, - list item. */
export function parseClauses(source: string): Omit<Clause, 'id'>[] {
  return source.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = /^(##|#|[-•*])\s+(.*)$/.exec(l);
    return { style: !m ? 'p' : m[1] === '#' ? 'h1' : m[1] === '##' ? 'h2' : 'li', text: m ? m[2]! : l };
  });
}
export const writeClauses = (list: Clause[]) => list.map((c) => ({ h1: '# ', h2: '## ', p: '', li: '- ' })[c.style] + c.text.replace(/\n/g, ' ')).join('\n\n');

export interface Piece { kind: 'same' | 'add' | 'del'; text: string }
/** What changed between two texts, word by word. */
export function diffWords(a: string, b: string): Piece[] {
  const cut = (t: string) => t.match(/\s+|[\p{L}\p{N}\p{M}]+|[^\s\p{L}\p{N}\p{M}]/gu) ?? [], x = cut(a), y = cut(b), out: Piece[] = [];
  const put = (kind: Piece['kind'], t: string) => { if (!t) return; const last = out.at(-1); if (last?.kind === kind) last.text += t; else out.push({ kind, text: t }); };
  let s = 0, e = 0;
  while (s < x.length && s < y.length && x[s] === y[s]) s++;
  while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
  const p = x.slice(s, x.length - e), q = y.slice(s, y.length - e), n = p.length, m = q.length;
  put('same', x.slice(0, s).join(''));
  if (n * m > 4_000_000) { put('del', p.join('')); put('add', q.join('')); } // too different to be worth comparing
  else {
    const w = m + 1, t = new Uint16Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = p[i] === q[j] ? t[(i + 1) * w + j + 1]! + 1 : Math.max(t[(i + 1) * w + j]!, t[i * w + j + 1]!);
    let i = 0, j = 0, del = '', add = '';
    const flush = () => { put('del', del); put('add', add); del = add = ''; };
    while (i < n || j < m) {
      if (i < n && j < m && p[i] === q[j]) {
        // A lone space between two changed words would make the text hard to read.
        const space = /^\s+$/.test(p[i]!) && (del || add) && i + 1 < n && j + 1 < m && p[i + 1] !== q[j + 1];
        if (space) { del += p[i]; add += q[j]; } else { flush(); put('same', p[i]!); }
        i++; j++;
      } else if (i < n && (j >= m || t[(i + 1) * w + j]! >= t[i * w + j + 1]!)) del += p[i++]; else add += q[j++];
    }
    flush();
  }
  put('same', x.slice(x.length - e).join(''));
  return out;
}

export type Side = 'US' | 'THEM';
export const negotiationBody = z.strictObject({ title: z.string().trim().min(1, 'Give it a name').max(200), text: z.string().max(500_000).default('') });
export const negotiationTextBody = z.strictObject({ version: z.number().int().min(1), text: z.string().max(500_000) });
export const negotiationSettingsBody = z.strictObject({ title: z.string().trim().min(1, 'Give it a name').max(200), shared: z.boolean(), closed: z.boolean() });
export const changeBody = z.discriminatedUnion('kind', [
  /** `base` is the text the person was looking at. */
  z.strictObject({ kind: z.literal('EDIT'), clauseId: id, base: text, text: text.trim().min(1, 'Write the new text, or suggest to remove it'), note: z.string().trim().max(1000).default(''), replaces: id.nullable().default(null) }),
  z.strictObject({ kind: z.literal('REMOVE'), clauseId: id, base: text, note: z.string().trim().max(1000).default(''), replaces: id.nullable().default(null) }),
  /** Goes after this clause, or to the start. */
  z.strictObject({ kind: z.literal('ADD'), clauseId: id.nullable(), style, text: text.trim().min(1, 'Write the new text'), note: z.string().trim().max(1000).default(''), replaces: id.nullable().default(null) }),
]);
export const decideChangeBody = z.strictObject({ accept: z.boolean() });
export const sendChangesBody = z.strictObject({ note: z.string().trim().max(2000).default('') });
export const agreeBody = z.strictObject({ version: z.number().int().min(1), agree: z.boolean() });
export const negotiationCommentBody = z.strictObject({ body: z.string().trim().min(1, 'Write a comment').max(4000), clauseId: id.nullable().default(null), page: z.number().int().min(1).max(2000).nullable().default(null), internal: z.boolean().default(false) });
export const commentDoneBody = z.strictObject({ done: z.boolean() });
export const negotiationFileQuery = z.strictObject({ as: z.enum(['pdf', 'docx', 'original']).default('pdf') });

export interface NegotiationDto { id: string; title: string; source: 'TEXT' | 'WORD' | 'PDF'; status: 'OPEN' | 'AGREED' | 'CLOSED'; version: number; guests: string[]; /** Changes of the other side that wait for us. */ waiting: number; updatedAt: string; mine: boolean }
export interface ChangeDto {
  id: string; kind: 'EDIT' | 'ADD' | 'REMOVE'; clauseId: string | null; base: string; text: string; style: ClauseStyle; note: string; side: Side; author: string;
  status: 'DRAFT' | 'OPEN' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN'; decidedBy: string | null; decidedAt: string | null; /** The clause was changed after this was suggested. */ outdated: boolean; createdAt: string;
}
export interface NegotiationCommentDto { id: string; clauseId: string | null; page: number | null; side: Side; author: string; mine: boolean; internal: boolean; body: string; done: boolean; createdAt: string }
export interface NegotiationVersionDto { id: string; number: number; note: string; createdAt: string }
export interface NegotiationDetailDto {
  id: string; title: string; source: 'TEXT' | 'WORD' | 'PDF'; status: 'OPEN' | 'AGREED' | 'CLOSED'; version: number; shared: boolean; clauses: Clause[]; pages: PageInfo[]; fileName: string | null;
  me: { name: string; side: Side; guest: boolean }; us: string; canChange: boolean; /** Nobody outside the team has seen it yet, so the text can still be rewritten. */ writing: boolean;
  changes: ChangeDto[]; comments: NegotiationCommentDto[]; versions: NegotiationVersionDto[]; agreed: { us: boolean; them: boolean }; guests: { id: string; name: string; email: string; openedAt: string | null }[]; documentId: string | null; brand: BrandDto | null;
}
export const clauseWord = (c: Pick<Clause, 'text'> | undefined) => { const t = c?.text.replace(/\s+/g, ' ').trim() ?? ''; return t.length > 60 ? `${t.slice(0, 60)}…` : t; };
