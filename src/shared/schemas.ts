import { z } from 'zod';
import type { Permission, PlanDto, Role } from './team';
import type { EnvelopeStatus } from './envelopes';

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
export const MAX_PAGES = 500;
export const MAX_FIELDS = 1000;

export const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address').max(254));
const newPassword = z.string().min(10, 'Use at least 10 characters').max(200);
export const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'This link is not valid');
const code = z.string().trim().min(6).max(20);

/** One line of text, trimmed. */
export const line = (max: number) => z.string().trim().max(max, `Use at most ${max} characters`).refine((v) => !/[\u0000-\u001f\u007f\u2028\u2029]/.test(v), 'Use a single line');
export const phone = z.string().trim().transform((v) => v.replace(/[\s().-]/g, '')).pipe(z.union([z.literal(''), z.string().regex(/^\+[1-9]\d{7,14}$/, 'Start with + and the country code, like +14155550100')]));
export const empty = z.strictObject({}).default({});
export const idParams = z.strictObject({ id: z.uuid() });

export const signupBody = z.strictObject({ name: z.string().trim().min(1, 'Enter your name').max(80), email, password: newPassword });
export const loginBody = z.strictObject({ email, password: z.string().min(1, 'Enter your password').max(200) });
export const optionalEmail = z.union([z.literal(''), email], { error: 'Enter a valid email address' });
export const emailBody = z.strictObject({ email });
export const tokenBody = z.strictObject({ token });
export const resetPasswordBody = z.strictObject({ token, password: newPassword });
export const codeBody = z.strictObject({ code });
export const disableTwoFactorBody = z.strictObject({ password: z.string().min(1).max(200), code });
export const updateMeBody = z.strictObject({ name: z.string().trim().min(1, 'Enter your name').max(80) });

export const COLOUR_MODES = ['light', 'dark', 'system'] as const;
/** What a person set up for themselves. It follows them to every device. */
const prefsShape = z.strictObject({
  theme: z.enum(COLOUR_MODES),
  /** Menu entries kept at the top. */
  pins: z.array(z.string().regex(/^\/[a-z]{1,30}$/)).max(12),
  /** Templates kept at the top. */
  favourites: z.array(z.uuid()).max(100),
  /** The list of first steps was put away. */
  startHidden: z.boolean(),
  /** Keys without Ctrl, such as "?". Some people press them by accident or use speech input. */
  shortcuts: z.boolean(),
  /** What to read when signing: the signing pages and the emails that ask for a signature. Empty means the sender decides. */
  language: z.enum(['', 'en', 'es', 'fr', 'de', 'pt', 'bn']),
  /** Dates and times in the app. Empty means the device decides. */
  timezone: z.string().max(64).refine((z) => { try { return !z || !!new Intl.DateTimeFormat('en', { timeZone: z }); } catch { return false; } }, 'Choose a time zone from the list'),
  /** Emails about what this person sent: signed, declined, expired, questions. */
  emailUpdates: z.boolean(),
  /** Emails from the team: approvals and mentions. */
  emailTeam: z.boolean(),
});
export type Prefs = z.infer<typeof prefsShape>;
export const DEFAULT_PREFS: Prefs = { theme: 'light', pins: [], favourites: [], startHidden: false, shortcuts: true, language: '', timezone: '', emailUpdates: true, emailTeam: true };
export const updatePrefsBody = prefsShape.partial();
export interface StartDto { signature: boolean; document: boolean; sent: boolean; template: boolean; team: boolean }

export const documentStatus = z.enum(['DRAFT', 'PROCESSING', 'COMPLETED', 'FAILED']);
export type DocumentStatus = z.infer<typeof documentStatus>;
export const documentName = z.string().trim().min(1, 'Enter a name').max(200);

export const listDocumentsQuery = z.strictObject({
  q: z.string().trim().max(200).optional(),
  status: z.enum(['DRAFT', 'AWAITING', 'COMPLETED']).optional(),
  sort: z.enum(['updatedAt', 'createdAt', 'name']).default('updatedAt'),
  dir: z.enum(['asc', 'desc']).default('desc'),
  folder: z.uuid().optional(),
  tag: z.string().trim().max(40).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export const tags = z.array(line(40).pipe(z.string().min(1))).max(20).transform((t) => [...new Set(t)]);
export const updateDocumentBody = z.strictObject({ name: documentName.optional(), folderId: z.uuid().nullable().optional(), tags: tags.optional() });
/** Builds a new document from pages of existing ones: merge, reorder, turn or leave out pages. */
export const arrangeBody = z.strictObject({ name: documentName, pages: z.array(z.strictObject({ documentId: z.uuid(), page: z.number().int().min(1).max(MAX_PAGES), rotate: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0) })).min(1, 'Keep at least one page').max(MAX_PAGES) });
const manyDocuments = (max: number) => z.array(z.uuid()).min(1, 'Choose at least one document').max(max, `Choose at most ${max} documents`).transform((x) => [...new Set(x)]);
export const batchBody = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('organise'), ids: manyDocuments(100), folderId: z.uuid().nullable().optional(), addTags: tags.optional() }),
  z.strictObject({ action: z.literal('delete'), ids: manyDocuments(100) }),
]);
export const zipBody = z.strictObject({ ids: manyDocuments(50) });
/** What could not be done, and why, so nobody has to guess. */
export interface BatchDto { done: number; skipped: { name: string; reason: string }[] }
export const fileQuery = z.strictObject({ kind: z.enum(['original', 'final']), download: z.enum(['0', '1']).default('0') });

export const fieldType = z.enum(['SIGNATURE', 'INITIALS', 'DATE', 'TEXT', 'CHECKBOX', 'DROPDOWN', 'RADIO', 'NUMBER', 'FORMULA', 'ATTACHMENT', 'STAMP', 'DRAWING']);
export type FieldType = z.infer<typeof fieldType>;
/** Fields you can place when you sign a document yourself. The others need someone to fill them in. */
export const SELF_FIELDS: readonly FieldType[] = ['SIGNATURE', 'INITIALS', 'DATE', 'TEXT', 'CHECKBOX', 'STAMP', 'DRAWING'];


const answerText = z.string().trim().min(1).max(200).refine((v) => !/[\u0000-\u001f\u007f\u2028\u2029]/.test(v), 'Use a single line');
export const fieldOptions = z.strictObject({
  choices: z.array(answerText).max(100).refine((c) => new Set(c).size === c.length, 'Each option can appear once').optional(),
  /** Radio buttons with the same group belong together; one of them can be chosen. */
  group: line(60).optional(),
  format: z.enum(['EMAIL', 'PHONE', 'ZIP', 'DIGITS', 'LETTERS']).optional(),
  maxLength: z.number().int().min(1).max(1000).optional(),
  min: z.number().optional(), max: z.number().optional(), decimals: z.number().int().min(0).max(6).optional(),
  formula: z.string().trim().max(500).optional(),
  prefill: line(1000).optional(),
  /** Shown to the signer, who cannot change it. */
  readOnly: z.boolean().optional(),
  showIf: z.strictObject({ fieldId: z.uuid(), op: z.enum(['filled', 'empty', 'equals']), value: line(200).optional() }).optional(),
});
export type FieldOptions = z.infer<typeof fieldOptions>;

const pct = z.number().min(0).max(100);
export const fieldInput = z
  .strictObject({
    id: z.uuid(),
    type: fieldType,
    page: z.number().int().min(1).max(MAX_PAGES),
    xPct: pct,
    yPct: pct,
    wPct: pct.min(0.2),
    hPct: pct.min(0.2),
    fontSize: z.number().min(6).max(72).default(12),
    value: z.string().max(1000).nullable().default(null),
    signatureId: z.uuid().nullable().default(null),
    /** Used when a document is sent: who fills the field, whether they must, and what to ask for. */
    recipientId: z.uuid().nullable().default(null),
    required: z.boolean().default(true),
    label: line(60).default(''),
    options: fieldOptions.default({}),
    /** Comes from a template and cannot be changed in envelopes made from it. */
    locked: z.boolean().default(false),
  })
  .superRefine((f, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (f.xPct + f.wPct > 100.01 || f.yPct + f.hPct > 100.01) issue('Field is outside the page');
    const image = ['SIGNATURE', 'INITIALS', 'STAMP', 'DRAWING'].includes(f.type);
    if (image && f.value !== null) issue('Signature fields take a saved signature, not text');
    if (!image && f.signatureId !== null) issue('Only signature fields can use a saved signature');
    if (f.type === 'DATE' && f.value !== null && !z.iso.date().safeParse(f.value).success) issue('Enter a valid date');
    if (f.type === 'CHECKBOX' && f.value !== null && f.value !== 'true') issue('Checkbox value must be true or empty');
    if (f.type === 'TEXT' && f.value !== null && /[\u0000-\u001f\u007f]/.test(f.value)) issue('Text must be a single line');
  });
export type FieldInput = z.infer<typeof fieldInput>;

export const saveFieldsBody = z.strictObject({
  revision: z.number().int().min(0),
  fields: z
    .array(fieldInput)
    .max(MAX_FIELDS)
    .refine((f) => new Set(f.map((x) => x.id)).size === f.length, 'Field ids must be unique'),
});
export const finalizeBody = z.strictObject({ revision: z.number().int().min(0), /** They ticked that they sign electronically. */ consent: z.literal(true).optional() });

export const signatureKind = z.enum(['SIGNATURE', 'INITIALS', 'STAMP', 'DRAWING']);
export type SignatureKind = z.infer<typeof signatureKind>;
export const createSignatureBody = z.strictObject({
  kind: signatureKind,
  method: z.enum(['DRAW', 'TYPE', 'UPLOAD']),
  /** PNG or JPEG bytes, base64 without a data: prefix. */
  image: z.base64().min(1).max(4_000_000),
});

const signatureName = line(40);
export const saveSignatureBody = createSignatureBody.extend({ name: signatureName.default('') });
/** One of each kind can be the one that is used first. */
export const updateSignatureBody = z.strictObject({ name: signatureName.optional(), isDefault: z.boolean().optional() });

export function isFieldFilled(f: { type: FieldType; value: string | null; signatureId: string | null }): boolean {
  if (f.type === 'CHECKBOX') return true;
  if (['SIGNATURE', 'INITIALS', 'STAMP', 'DRAWING'].includes(f.type)) return f.signatureId !== null;
  return !!f.value?.trim();
}

export interface PageInfo { x: number; y: number; width: number; height: number; rotation: number }
export interface UserDto {
  /** What the team asks for before this person can go on. */
  needs: 'TWO_FACTOR' | 'SSO' | null; /** Logged in through the team's own provider. */ sso: boolean; deleteAt: string | null;
  id: string; name: string; email: string; twoFactorEnabled: boolean;
  workspace: { id: string; name: string; role: Role; can: Permission[]; plan: PlanDto };
  workspaces: { id: string; name: string; role: Role }[];
  delegation: { name: string; email: string; from: string; until: string } | null;
  prefs: Prefs;
}
export interface DocumentDto {
  id: string; name: string; status: DocumentStatus; pageCount: number; sizeBytes: number;
  createdAt: string; updatedAt: string; completedAt: string | null; error: string | null;
  envelope: { id: string; title: string; status: EnvelopeStatus } | null;
  folderId: string | null; tags: string[]; owner: { id: string; name: string };
}
export interface DocumentDetailDto extends DocumentDto { revision: number; pages: PageInfo[]; fields: FieldInput[]; signatures: SignatureDto[]; originalSha256: string; finalSha256: string | null }
export interface DocumentListDto { items: DocumentDto[]; total: number; page: number; pageSize: number; counts: { all: number; draft: number; awaiting: number; completed: number } }
export interface SignatureDto { id: string; kind: SignatureKind; method: 'DRAW' | 'TYPE' | 'UPLOAD'; url: string; width: number; height: number; createdAt: string; /** Only for signatures in someone's own account. */ name?: string; isDefault?: boolean }
export interface ApiErrorDto { error: { code: string; message: string; fields?: Record<string, string> } }
