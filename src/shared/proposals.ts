import { z } from 'zod';
import type { BrandDto } from './envelopes';
import { currency, type Currency, paymentTerms, priceItem, recurrence, selection, tiers, type Totals } from './money';
import { documentName, email, line, optionalEmail, token } from './schemas';

/** Rich text, exactly as the editor stores it. Anything not listed here is refused, so no script can get in. */
const href = z.string().trim().max(2000).regex(/^(https?:\/\/|mailto:)/i, 'Links start with https:// or mailto:');
const mark = z.discriminatedUnion('type', [
  z.strictObject({ type: z.enum(['bold', 'italic', 'underline', 'strike']) }),
  z.object({ type: z.literal('link'), attrs: z.object({ href }).transform((a) => ({ href: a.href })) }).transform((m) => ({ type: m.type, attrs: m.attrs })),
]);
export interface TextNode { type: string; attrs?: { level?: number; start?: number }; text?: string; marks?: z.output<typeof mark>[]; content?: TextNode[] }
const NODES = ['paragraph', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'hardBreak', 'horizontalRule', 'text'] as const;
const node: z.ZodType<TextNode> = z.lazy(() => z.object({
  type: z.enum(NODES), attrs: z.object({ level: z.number().int().min(1).max(3).optional(), start: z.number().int().min(0).max(9999).nullish().transform((v) => v ?? undefined) }).optional(),
  text: z.string().max(20_000).optional(), marks: z.array(mark).max(5).optional(), content: z.array(node).max(500).optional(),
}));
const depth = (n: TextNode): number => 1 + Math.max(0, ...(n.content ?? []).map(depth));
export const richText = z.object({ type: z.literal('doc'), content: z.array(node).max(500).default([]) }).refine((d) => depth(d as TextNode) < 14, 'This text is nested too deeply');
export type RichText = z.infer<typeof richText>;
export const plainDoc = (...paragraphs: string[]): RichText => ({ type: 'doc', content: paragraphs.map((text) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })) });
export const headingDoc = (level: number, text: string, ...rest: string[]): RichText => ({ type: 'doc', content: [{ type: 'heading', attrs: { level }, content: [{ type: 'text', text }] }, ...plainDoc(...rest).content] });

const id = z.uuid();
const textBlock = z.strictObject({ id, type: z.literal('text'), doc: richText });
const imageBlock = z.strictObject({ id, type: z.literal('image'), assetId: z.uuid(), alt: line(200).default(''), width: z.number().int().min(20).max(100).default(100) });
/** Only these two sites can be shown inside a proposal. */
export function videoOf(url: string): { site: 'youtube' | 'vimeo'; id: string } | null {
  const y = /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})(?=$|[&?#/])/.exec(url);
  if (y) return { site: 'youtube', id: y[1]! };
  const v = /^https:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d{6,12})(?=$|[?#/])/.exec(url);
  return v ? { site: 'vimeo', id: v[1]! } : null;
}
export const describeVideo = (b: { title: string }, v: Record<string, string>) => `Watch the video${b.title ? `: ${fillVariables(b.title, v)}` : ''}`;
const block = z.discriminatedUnion('type', [
  textBlock, imageBlock,
  z.strictObject({ id, type: z.literal('video'), url: z.string().trim().max(300).refine((u) => !u || !!videoOf(u), 'Paste a YouTube or Vimeo link'), title: line(200).default('') }),
  z.strictObject({ id, type: z.literal('table'), header: z.boolean().default(true), rows: z.array(z.array(z.string().trim().max(1000)).min(1).max(8)).min(1).max(100).refine((r) => r.every((x) => x.length === r[0]!.length), 'Every row needs the same number of cells') }),
  z.strictObject({ id, type: z.literal('columns'), columns: z.array(z.array(z.discriminatedUnion('type', [textBlock, imageBlock])).max(10)).min(2).max(3) }),
  z.strictObject({ id, type: z.literal('pagebreak') }),
  z.strictObject({ id, type: z.literal('pricing'), title: line(200).default(''), items: z.array(priceItem).max(200), discount: z.number().int().min(0).max(10_000).default(0) }),
]);
export type Block = z.infer<typeof block>;
export type PricingBlock = Extract<Block, { type: 'pricing' }>;
export const blocks = z.array(block).max(300, 'Use at most 300 blocks').superRefine((all, ctx) => {
  const ids = all.flatMap((b) => [b.id, ...(b.type === 'columns' ? b.columns.flat().map((x) => x.id) : b.type === 'pricing' ? b.items.map((x) => x.id) : [])]);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', message: 'Two blocks have the same id' });
});
export const FONTS = { jakarta: 'Modern', serif: 'Classic' } as const;
export const theme = z.strictObject({ accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #1D4F8C').default('#4A6A10'), font: z.enum(['jakarta', 'serif']).default('jakarta'), size: z.enum(['compact', 'normal', 'large']).default('normal') });
export type Theme = z.infer<typeof theme>;
export const THEMES: { name: string; theme: Theme }[] = [
  { name: 'Meadow', theme: { accent: '#4A6A10', font: 'jakarta', size: 'normal' } }, { name: 'Harbour', theme: { accent: '#1D4F8C', font: 'jakarta', size: 'normal' } },
  { name: 'Ledger', theme: { accent: '#3D5250', font: 'serif', size: 'normal' } }, { name: 'Terracotta', theme: { accent: '#A3441C', font: 'serif', size: 'large' } },
];

export const proposalStatus = z.enum(['DRAFT', 'IN_REVIEW', 'APPROVED', 'SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'WITHDRAWN', 'TEMPLATE']);
export type ProposalStatus = z.infer<typeof proposalStatus>;
const variableName = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'Use small letters, numbers and _');
/** Everything that makes up a proposal. A frozen copy of this is what the client sees. */
export const proposalContent = z.strictObject({
  title: documentName.pipe(line(200)), client: z.strictObject({ name: line(80).default(''), email: optionalEmail.default(''), company: line(100).default('') }).prefault({}),
  message: z.string().trim().max(1000).default(''), currency: currency.default('USD'), theme: theme.prefault({}), blocks: blocks.default([]),
  variables: z.record(variableName, line(500)).refine((v) => Object.keys(v).length <= 50, 'Use at most 50 variables').default({}),
  validDays: z.number().int().min(1).max(365).default(30), payment: paymentTerms.default({ kind: 'NONE' }),
  /** Turns an accepted proposal into an entry in the contract store. */
  term: z.strictObject({ months: z.number().int().min(1).max(120), renews: z.boolean(), noticeDays: z.number().int().min(0).max(180) }).nullable().default(null),
});
export type ProposalContent = z.infer<typeof proposalContent>;
export const tablesOf = (c: Pick<ProposalContent, 'blocks'>) => c.blocks.filter((b) => b.type === 'pricing');

export const VARIABLES: Record<string, string> = {
  'client.name': 'Client name', 'client.company': 'Client company', 'client.email': 'Client email', 'sender.name': 'Your name', 'sender.email': 'Your email', 'sender.company': 'Your company',
  'proposal.title': 'Proposal title', total: 'Total price', monthly: 'Price per month', yearly: 'Price per year', today: 'Date sent', valid_until: 'Last day to accept',
};
const VARIABLE = /\{\{\s*([a-z][a-z0-9_.]{0,59})\s*\}\}/g;
export const fillVariables = (text: string, values: Record<string, string>) => text.replace(VARIABLE, (whole, k: string) => (Object.hasOwn(values, k) ? values[k]! : whole));
function textsOf(c: Pick<ProposalContent, 'blocks' | 'title'>): string[] {
  const walk = (n: TextNode): string[] => [n.text ?? '', ...(n.content ?? []).flatMap(walk)];
  const one = (b: Block): string[] => (b.type === 'text' ? walk(b.doc as TextNode) : b.type === 'table' ? b.rows.flat() : b.type === 'columns' ? b.columns.flat().flatMap(one) : b.type === 'pricing' ? [b.title, ...b.items.flatMap((i) => [i.name, i.description])] : b.type === 'image' ? [b.alt] : b.type === 'video' ? [b.title] : []);
  return [c.title, ...c.blocks.flatMap(one)];
}
/** Variables used in the text that have no value yet. */
export function emptyVariables(c: Pick<ProposalContent, 'blocks' | 'title'>, values: Record<string, string>): string[] {
  return [...new Set(textsOf(c).flatMap((t) => [...t.matchAll(VARIABLE)].map((m) => m[1]!)))].filter((k) => !values[k]);
}
/** Pages as the client sees them: a page break starts a new one. Used for "time per page". */
export function sections(all: Block[]): Block[][] {
  const out: Block[][] = [[]];
  for (const b of all) if (b.type === 'pagebreak') out.push([]); else out.at(-1)!.push(b);
  return out.filter((s, i) => s.length || i === 0);
}
export const sectionTitle = (s: Block[], n: number) => { for (const b of s) if (b.type === 'text') { const h = (b.doc.content as TextNode[]).find((x) => x.type === 'heading'); const t = h?.content?.map((x) => x.text ?? '').join('').trim(); if (t) return t.slice(0, 80); } return `Page ${n + 1}`; };

const revision = z.number().int().min(0);
export const proposalsQuery = z.strictObject({ q: z.string().trim().max(200).optional(), view: z.enum(['draft', 'review', 'sent', 'won', 'lost']).optional(), template: z.enum(['0', '1']).default('0'), page: z.coerce.number().int().min(1).max(10_000).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(15) });
export const createProposalBody = z.strictObject({ template: z.boolean().default(false), from: z.uuid().nullable().default(null), title: documentName.optional() });
export const saveProposalBody = z.strictObject({ revision, content: proposalContent, shared: z.boolean().optional() });
export const revisionBody = z.strictObject({ revision });
export const versionParams = z.strictObject({ id: z.uuid(), number: z.coerce.number().int().min(1).max(100_000) });
export const endBody = z.strictObject({ reason: z.string().trim().max(500).default('') });
export const decideBody = z.strictObject({ approve: z.boolean(), note: z.string().trim().max(1000).default('') }).refine((b) => b.approve || b.note, { message: 'Say what has to change', path: ['note'] });
export const commentBody = z.strictObject({
  body: z.string().trim().max(4000).default(''), blockId: z.uuid().nullable().default(null), parentId: z.uuid().nullable().default(null),
  /** Team notes are never shown to the client. */
  internal: z.boolean().default(true), mentions: z.array(z.uuid()).max(20).default([]), suggestion: richText.nullable().default(null),
}).refine((b) => b.body || b.suggestion, { message: 'Write a comment', path: ['body'] });
export const guestCommentBody = z.strictObject({ body: z.string().trim().min(1, 'Write a comment').max(4000), blockId: z.uuid().nullable().default(null) });
export const commentStateBody = z.strictObject({ state: z.enum(['OPEN', 'RESOLVED', 'ACCEPTED', 'REJECTED']), revision: revision.optional() });
export const childParams = z.strictObject({ id: z.uuid(), childId: z.uuid() });
export const libraryBody = z.strictObject({ name: line(100).pipe(z.string().min(1, 'Enter a name')), blocks: blocks.refine((b) => b.length > 0, 'Choose something to save'), shared: z.boolean().default(true) });
export const openProposalBody = z.strictObject({ token, visitor: z.string().regex(/^[\w-]{16,64}$/) });
export const visitBody = z.strictObject({ visitId: z.uuid(), section: z.number().int().min(0).max(300) });
export const acceptBody = z.strictObject({ version: z.number().int().min(1), selection, /** What the page showed. The server works it out again and refuses if it differs. */ expected: z.strictObject({ once: z.number().int(), month: z.number().int(), year: z.number().int() }), name: line(80).pipe(z.string().min(1, 'Enter your name')), signature: z.strictObject({ method: z.enum(['DRAW', 'TYPE', 'UPLOAD']), image: z.base64().min(1).max(4_000_000) }), consent: z.string().max(20) });
export const shareBody = z.strictObject({ name: line(80).pipe(z.string().min(1, 'Enter a name')), email });
export const payBody = z.strictObject({ paymentId: z.uuid() });
export const refundBody = z.strictObject({ amount: z.number().int().min(1, 'Enter an amount') });
export const markPaidBody = z.strictObject({ method: line(100).pipe(z.string().min(1, 'Say how it was paid')) });

const productFields = z.strictObject({
  name: line(200).pipe(z.string().min(1, 'Enter a name')), sku: line(60).default(''), description: z.string().trim().max(1000).default(''), unit: line(30).default(''), currency, price: z.number().int().min(0).max(10_000_000_000), tax: z.number().int().min(0).max(10_000).default(0), every: recurrence.default('once'),
  tiers: tiers.default([]), parts: z.array(z.strictObject({ productId: z.uuid(), quantity: z.number().int().min(1).max(10_000_000) })).max(30).default([]), active: z.boolean().default(true),
});
export const productBody = productFields;
export const productsQuery = z.strictObject({ q: z.string().trim().max(200).optional(), currency: currency.optional(), all: z.enum(['0', '1']).default('0') });
export const ruleBody = z.strictObject({ name: line(100).pipe(z.string().min(1, 'Enter a name')), currency, minValue: z.number().int().min(0).max(1_000_000_000_000).nullable(), minDiscount: z.number().int().min(1).max(10_000).nullable(), approverIds: z.array(z.uuid()).min(1, 'Choose who approves').max(5).refine((a) => new Set(a).size === a.length, 'The same person is listed twice'), active: z.boolean().default(true) }).refine((r) => r.minValue !== null || r.minDiscount !== null, { message: 'Set a value, a discount, or both', path: ['minValue'] });
export const salesSettingsBody = z.strictObject({ currency, maxDiscount: z.number().int().min(0).max(10_000).nullable(), payText: z.string().trim().max(1000) });
export const salesQuery = z.strictObject({ from: z.iso.date(), to: z.iso.date(), currency }).refine((q) => q.to >= q.from && Date.parse(q.to) - Date.parse(q.from) <= 366 * 86_400_000, { message: 'Choose up to one year', path: ['to'] });

const roomName = line(100).pipe(z.string().min(1, 'Enter a name'));
export const roomBody = z.strictObject({ name: roomName, welcome: z.string().trim().max(1000).default('') });
export const updateRoomBody = roomBody.extend({ closed: z.boolean() });
export const roomGuestBody = shareBody;
export const taskBody = z.strictObject({ title: line(200).pipe(z.string().min(1, 'Say what has to be done')), side: z.enum(['US', 'CLIENT']), dueOn: z.iso.date().nullable().default(null) });
export const taskDoneBody = z.strictObject({ done: z.boolean() });
export const messageBody = z.strictObject({ body: z.string().trim().min(1, 'Write a message').max(4000) });
export const linkProposalBody = z.strictObject({ proposalId: z.uuid() });

export const contractBody = z.strictObject({ title: documentName.pipe(line(200)), party: line(120).default(''), startsOn: z.iso.date(), endsOn: z.iso.date().nullable(), renewMonths: z.number().int().min(1).max(120).nullable().default(null), noticeDays: z.number().int().min(0).max(365).default(30), value: z.number().int().min(0).max(1_000_000_000_000).nullable().default(null), currency: currency.default('USD'), notes: z.string().trim().max(2000).default('') })
  .refine((c) => !c.endsOn || c.endsOn >= c.startsOn, { message: 'The last day is before the first', path: ['endsOn'] }).refine((c) => !c.renewMonths || c.endsOn, { message: 'A contract that renews needs an end date', path: ['endsOn'] });
export const createContractBody = z.strictObject({ envelopeId: z.uuid().nullable().default(null), contract: contractBody });
export const contractsQuery = z.strictObject({ q: z.string().trim().max(200).optional(), view: z.enum(['active', 'ending', 'ended']).optional(), page: z.coerce.number().int().min(1).max(10_000).default(1) });

export type PaymentStatus = 'DUE' | 'PROCESSING' | 'PAID' | 'FAILED' | 'PART_REFUNDED' | 'REFUNDED' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED';
export interface PaymentDto { id: string; kind: 'ONE_OFF' | 'SUBSCRIPTION' | 'INVOICE'; label: string; amount: number; refunded: number; currency: Currency; dueAt: string; interval: 'month' | 'year' | null; status: PaymentStatus; method: string | null; paidAt: string | null; error: string | null }
export interface ProposalDto { id: string; title: string; status: ProposalStatus; client: { name: string; email: string; company: string }; currency: Currency; value: number; owner: { id: string; name: string }; mine: boolean; shared: boolean; updatedAt: string; sentAt: string | null; viewedAt: string | null; expiresAt: string | null; endedAt: string | null; viewingNow: boolean }
export interface ProposalListDto { items: ProposalDto[]; total: number; counts: { all: number; draft: number; review: number; sent: number; won: number; lost: number } }
export interface ApprovalDto { id: string; step: number; rule: string; approver: { id: string; name: string }; status: 'WAITING' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'; note: string; decidedAt: string | null; decidedBy: string | null; canDecide: boolean }
export interface ProposalEventDto { type: string; actor: string; detail: string | null; createdAt: string }
export interface AcceptanceDto { name: string; email: string; at: string; version: number; totals: Totals; pdf: 'PROCESSING' | 'READY' | 'FAILED' }
export interface ProposalDetailDto extends ProposalDto { revision: number; content: ProposalContent; assets: Record<string, string>; variables: Record<string, string>; approvals: ApprovalDto[]; events: ProposalEventDto[]; payments: PaymentDto[]; acceptance: AcceptanceDto | null; liveVersion: number | null; endReason: string | null; guests: { id: string; name: string; email: string; role: 'CLIENT' | 'VIEWER'; invitedBy: string }[]; roomId: string | null }
export interface VersionDto { number: number; kind: 'SAVED' | 'SENT'; by: string; createdAt: string; title: string }
export interface VersionDetailDto extends VersionDto { content: ProposalContent; assets: Record<string, string>; variables: Record<string, string> }
export interface CommentDto { id: string; parentId: string | null; blockId: string | null; author: string; mine: boolean; client: boolean; internal: boolean; body: string; suggestion: RichText | null; state: 'OPEN' | 'RESOLVED' | 'ACCEPTED' | 'REJECTED'; createdAt: string }
export interface VisitDto { id: string; name: string; email: string; version: number; startedAt: string; lastSeenAt: string; seconds: number; device: string | null; newDevice: boolean; now: boolean }
export interface AnalyticsDto { opens: number; people: number; seconds: number; lastSeenAt: string | null; pages: { title: string; seconds: number }[]; visits: VisitDto[]; forwarded: boolean }
export interface LibraryItemDto { id: string; name: string; blocks: Block[]; shared: boolean; mine: boolean; updatedAt: string }
export interface ProductDto { id: string; name: string; sku: string; description: string; unit: string; currency: Currency; price: number; tax: number; every: z.infer<typeof recurrence>; tiers: { from: number; price: number }[]; parts: { productId: string; quantity: number }[]; active: boolean }
export interface RuleDto { id: string; name: string; currency: Currency; minValue: number | null; minDiscount: number | null; approverIds: string[]; active: boolean }
export interface SalesSettingsDto { currency: Currency; maxDiscount: number | null; payText: string; stripe: 'OFF' | 'NOT_CONNECTED' | 'UNFINISHED' | 'READY' }
export interface ReviewDto { id: string; proposal: ProposalDto; rule: string; askedBy: string; since: string }
export interface SalesDto { sent: number; viewed: number; won: number; lost: number; open: number; sentValue: number; wonValue: number; closeRate: number | null; daysToClose: number | null; days: { day: string; sent: number; completed: number }[]; people: { userId: string; name: string; sent: number; won: number; lost: number; wonValue: number; closeRate: number | null }[]; otherCurrencies: Currency[] }
export interface ClientViewDto {
  state: 'OPEN' | 'UPDATING' | 'ACCEPTED' | 'CLOSED'; reason: 'DECLINED' | 'EXPIRED' | 'WITHDRAWN' | null; me: { name: string; email: string; role: 'CLIENT' | 'VIEWER' }; sender: string; brand: BrandDto | null; title: string;
  version: number; content: Omit<ProposalContent, 'client' | 'term'> | null; assets: Record<string, string>; variables: Record<string, string>; expiresAt: string | null;
  comments: CommentDto[]; acceptance: AcceptanceDto | null; payments: PaymentDto[]; canPayOnline: boolean; payText: string;
}
export interface RoomDto { id: string; name: string; closed: boolean; people: number; openTasks: number; updatedAt: string }
export interface RoomTaskDto { id: string; title: string; side: 'US' | 'CLIENT'; dueOn: string | null; doneAt: string | null; doneBy: string | null }
export interface RoomDetailDto { id: string; name: string; welcome: string; closed: boolean; brand: BrandDto | null; me: { name: string; guest: boolean }; guests: { id: string; name: string; email: string; openedAt: string | null }[]; files: { id: string; name: string; sizeBytes: number; by: string; createdAt: string }[]; tasks: RoomTaskDto[]; messages: { id: string; author: string; client: boolean; mine: boolean; body: string; createdAt: string }[]; proposals: { id: string; title: string; status: ProposalStatus; path: string | null }[]; canChange: boolean }
export interface ContractDto { id: string; title: string; party: string; startsOn: string; endsOn: string | null; renewMonths: number | null; noticeDays: number; noticeOn: string | null; value: number | null; currency: Currency; notes: string; envelopeId: string | null; proposalId: string | null; state: 'active' | 'ending' | 'ended'; owner: string; mine: boolean }

export const PROPOSAL_EVENT: Record<string, string> = { CREATED: 'Created', REVIEW_ASKED: 'Sent for approval', STEP_APPROVED: 'Approved', STEP_REJECTED: 'Sent back', SENT: 'Sent', OPENED: 'Opened', SHARED: 'Shared', REVISED: 'Taken back to change', RESTORED: 'Older version restored', ACCEPTED: 'Accepted and signed', DECLINED: 'Declined', EXPIRED: 'Expired', WITHDRAWN: 'Withdrawn', PAID: 'Paid', PAYMENT_FAILED: 'Payment failed', REFUNDED: 'Refunded', COMMENTED: 'Client commented' };
