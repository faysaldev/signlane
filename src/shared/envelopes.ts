import { z } from 'zod';
import { type Language, language } from './i18n';
import type { IdCheckDto, NotaryDto } from './everywhere';
import { createSignatureBody, documentName, email, type FieldInput, line, MAX_FIELDS, optionalEmail, type PageInfo, phone, type SignatureDto, signatureKind, tags, token } from './schemas';

export const MAX_RECIPIENTS = 30;
export const MAX_ENVELOPE_DOCUMENTS = 10;

export const envelopeStatus = z.enum(['DRAFT', 'SCHEDULED', 'SENT', 'FINISHING', 'FAILED', 'COMPLETED', 'DECLINED', 'VOIDED', 'EXPIRED', 'TEMPLATE']);
export type EnvelopeStatus = z.infer<typeof envelopeStatus>;
export const recipientRole = z.enum(['SIGNER', 'APPROVER', 'VIEWER', 'CC']);
export type RecipientRole = z.infer<typeof recipientRole>;
export type RecipientStatus = 'WAITING' | 'SENT' | 'VIEWED' | 'COMPLETED' | 'DECLINED' | 'SKIPPED';
/** Signers and approvers hold up the next step until they are done. */
export const mustAct = (role: RecipientRole) => role === 'SIGNER' || role === 'APPROVER';

const personName = line(80).pipe(z.string().min(1, 'Enter a name'));
const reason = z.string().trim().min(1, 'Enter a reason').max(500);
const note = z.string().trim().max(1000, 'Use at most 1000 characters');
const expiryDays = z.number().int().min(1, 'Use at least 1 day').max(365, 'Use at most 365 days');
const reminderDays = z.number().int().min(1).max(30).nullable();

export const envelopeParams = z.strictObject({ id: z.uuid() });
export const envelopeDocumentParams = z.strictObject({ id: z.uuid(), documentId: z.uuid() });
export const envelopeFileParams = z.strictObject({ id: z.uuid(), fileId: z.uuid() });
export const envelopeRecipientParams = z.strictObject({ id: z.uuid(), recipientId: z.uuid() });

export const listEnvelopesQuery = z.strictObject({
  q: z.string().trim().max(200).optional(),
  view: z.enum(['draft', 'awaiting', 'completed', 'stopped']).optional(),
  folder: z.uuid().optional(),
  tag: z.string().trim().max(40).optional(),
  template: z.enum(['0', '1']).default('0'),
  ids: z.string().max(4000).transform((x) => x.split(',')).pipe(z.array(z.uuid()).max(100)).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(15),
});
export const createEnvelopeBody = z.strictObject({ documentId: z.uuid(), template: z.boolean().default(false) });
export const addDocumentBody = z.strictObject({ documentId: z.uuid() });
export const recipientInput = z.strictObject({
  /** null for a new person; the server gives them an id. */
  id: z.uuid().nullable(), role: recipientRole, step: z.number().int().min(1).max(MAX_RECIPIENTS), emailCode: z.boolean().default(false),
  /** Name and email may stay empty while drafting. Everything is checked before sending. */
  name: line(80).default(''), email: optionalEmail.default(''),
  /** What this person is called in a template, such as "Client". */
  roleName: line(60).default(''),
  /** Signs on the sender's device. */
  inPerson: z.boolean().default(false),
  /** Anyone in this group can act; the first one to finish counts. */
  groupId: z.uuid().nullable().default(null),
  /** Waits this long after the step before is done. */
  delayHours: z.number().int().min(0).max(720, 'Wait at most 30 days').default(0),
  /** Takes part only when an earlier answer matches. */
  condition: z.strictObject({ documentId: z.uuid(), fieldId: z.uuid(), op: z.enum(['filled', 'empty', 'equals']), value: line(200).optional() }).nullable().default(null),
  hiddenDocumentIds: z.array(z.uuid()).max(MAX_ENVELOPE_DOCUMENTS).default([]),
  /** The language of their emails and signing page. */
  language: language.default('en'),
  phone: phone.default(''), delivery: z.enum(['EMAIL', 'SMS', 'WHATSAPP']).default('EMAIL'), smsCode: z.boolean().default(false),
  /** Shows an ID to a partner before anything can be read. */
  idCheck: z.boolean().default(false),
  /** Someone they name while signing has to sign after them. */
  witness: z.boolean().default(false),
}).superRefine((r, ctx) => {
  if (!r.name && !r.email && !r.roleName && !r.groupId) ctx.addIssue({ code: 'custom', message: 'Enter a name', path: ['name'] });
  if (r.inPerson && !mustAct(r.role)) ctx.addIssue({ code: 'custom', message: 'Only people who sign or approve can do it in person', path: ['inPerson'] });
  if (r.groupId && (r.delivery !== 'EMAIL' || r.smsCode)) ctx.addIssue({ code: 'custom', message: 'Groups are reached by email', path: ['delivery'] });
  if (r.inPerson && (r.delivery !== 'EMAIL' || r.smsCode)) ctx.addIssue({ code: 'custom', message: 'Text messages are for people who sign on their own device', path: ['smsCode'] });
  if (r.witness && r.role !== 'SIGNER') ctx.addIssue({ code: 'custom', message: 'Only a signer can have a witness', path: ['witness'] });
  if (r.inPerson && r.groupId) ctx.addIssue({ code: 'custom', message: 'A group cannot sign in person', path: ['inPerson'] });
  if (r.emailCode && r.smsCode) ctx.addIssue({ code: 'custom', message: 'Choose one kind of code, by email or by text message', path: ['smsCode'] });
  if (r.inPerson && r.emailCode) ctx.addIssue({ code: 'custom', message: 'Email codes are for people who sign on their own device', path: ['emailCode'] });
  if (r.idCheck && (r.inPerson || r.groupId || !mustAct(r.role))) ctx.addIssue({ code: 'custom', message: 'ID checks are for one person who signs or approves on their own device', path: ['idCheck'] });
});
export type RecipientInput = z.infer<typeof recipientInput>;
/** What to call someone who may not have a name yet. */
export const displayName = (r: { name: string; roleName: string; email: string }) => r.name || r.roleName || r.email || 'Unnamed person';
export const saveEnvelopeBody = z.strictObject({
  revision: z.number().int().min(0), title: documentName.pipe(line(200)), message: note, expiryDays, reminderDays,
  shared: z.boolean().optional(), folderId: z.uuid().nullable().optional(), tags: tags.optional(),
  recipients: z.array(recipientInput).max(MAX_RECIPIENTS, `Add at most ${MAX_RECIPIENTS} people`).superRefine((all, ctx) => {
    const seen = new Set<string>();
    all.forEach((r, i) => { if (r.email && seen.has(r.email)) ctx.addIssue({ code: 'custom', message: 'This person is already on the list', path: [i, 'email'] }); seen.add(r.email); });
  }),
});
export const sendEnvelopeBody = z.strictObject({ revision: z.number().int().min(0), sendAt: z.iso.datetime().nullable().default(null),
  /** Waits a few seconds, so the sender can still take it back. */
  undo: z.boolean().default(false) });
export const UNDO_MS = 8000;
export const readyParams = z.strictObject({ key: z.enum(['nda', 'lease', 'offer', 'services']) });
export type ReadyKey = z.infer<typeof readyParams>['key'];
export interface ReadyDto { key: ReadyKey; title: string; text: string; roles: string[] }
export const voidBody = z.strictObject({ reason });
export const correctRecipientBody = z.strictObject({ name: personName, email });
export const extendBody = z.strictObject({ expiryDays, reminderDays });

export const openLinkBody = z.strictObject({ token, embed: z.boolean().default(false) });
export const signCodeBody = z.strictObject({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digit code') });
export const consentBody = z.strictObject({ language: language.default('en'), accepted: z.literal(true), version: z.string().max(20) });
export const signerSignatureBody = z.union([createSignatureBody, z.strictObject({ kind: signatureKind, savedId: z.uuid() })]);
/** Keeps unfinished answers. They hold only what changed, and an empty value means it was cleared. */
export const draftBody = z.strictObject({
  values: z.array(z.strictObject({ documentId: z.uuid(), fieldId: z.uuid(), value: line(1000).nullable(), signatureId: z.uuid().nullable(), fileId: z.uuid().nullable().default(null) }))
    .max(MAX_FIELDS * MAX_ENVELOPE_DOCUMENTS)
    .refine((v) => new Set(v.map((x) => x.documentId + x.fieldId)).size === v.length, 'Each field can be filled once'),
});
export type FieldAnswer = z.infer<typeof draftBody>['values'][number];
export const witnessBody = z.strictObject({ name: personName, email });
export const completeBody = draftBody.extend({
  /** Documents this person read to the end and accepts. */
  accepted: z.array(z.uuid()).max(MAX_ENVELOPE_DOCUMENTS).default([]),
  witness: witnessBody.nullable().default(null),
});
export const documentSettingsBody = z.strictObject({ mustAccept: z.boolean() });
const messageText = z.string().trim().min(1, 'Write a question').max(1000, 'Use at most 1000 characters');
export const askBody = z.strictObject({ text: messageText, documentId: z.uuid().nullable().default(null), page: z.number().int().min(1).nullable().default(null) });
/** Answers in the thread this message belongs to. */
export const answerBody = z.strictObject({ messageId: z.uuid(), text: messageText });
export interface SignerMessageDto { id: string; recipientId: string; /** The signer's address, which with the person makes one thread. */ email: string; fromSender: boolean; name: string; text: string; document: { id: string; name: string } | null; page: number | null; createdAt: string }
export const declineBody = z.strictObject({ reason });
export const reassignBody = z.strictObject({ name: personName, email, reason: z.string().trim().max(500).default('') });
export const verifyBody = z.strictObject({ sha256: z.string().regex(/^[0-9a-f]{64}$/) });

/** Change the version whenever the wording changes, so records show what each person agreed to. */
export const CONSENT_VERSION = '2026-12-22';
export const CONSENT_TEXT = [
  'You agree to receive and sign these documents electronically. Your electronic signature has the same meaning as one written by hand.',
  'You can ask the sender for a paper copy or withdraw your agreement before you finish. To do that, close this page or choose Decline.',
  'You need a recent web browser, an email address and a way to open PDF files. We record your name, email, IP address, device and the time as proof of signing.',
];

/** Colours for people, by position. `ink` is readable on `fill`. */
export const PEOPLE_COLORS = [
  { ink: '#3F6A00', fill: '#E4F7BF', line: '#6F9C1C' }, { ink: '#1D4F8C', fill: '#D6E7FB', line: '#4F8FD0' }, { ink: '#9A3B12', fill: '#FFE0CF', line: '#E9703A' },
  { ink: '#5B34B5', fill: '#E6DCFC', line: '#895BF4' }, { ink: '#8A2350', fill: '#FBD9E6', line: '#D6578B' }, { ink: '#0F5F5C', fill: '#CDEFEC', line: '#2A9C96' },
  { ink: '#7A5200', fill: '#FCEBC0', line: '#D79A10' }, { ink: '#3A4F4D', fill: '#DCE5E3', line: '#5F7A77' },
] as const;
export const personColor = (position: number) => PEOPLE_COLORS[position % PEOPLE_COLORS.length]!;

export interface RecipientDto { id: string; position: number; step: number; name: string; email: string; role: RecipientRole; emailCode: boolean; status: RecipientStatus; sentAt: string | null; viewedAt: string | null; completedAt: string | null;
  roleName: string; inPerson: boolean; groupId: string | null; groupName: string | null; delayHours: number; inviteAt: string | null; condition: RecipientInput['condition']; hiddenDocumentIds: string[];
  language: Language; phone: string; delivery: 'EMAIL' | 'SMS' | 'WHATSAPP'; smsCode: boolean; idCheck: boolean; /** Has to bring a witness. */ witness: boolean; /** Is the witness of this person. */ witnessForId: string | null }
export interface EnvelopeDto { id: string; title: string; status: EnvelopeStatus; recipients: RecipientDto[]; documentCount: number; firstDocumentId: string | null; updatedAt: string; sentAt: string | null; sendAt: string | null; expiresAt: string | null; endedAt: string | null;
  shared: boolean; folderId: string | null; tags: string[]; owner: { id: string; name: string }; /** Whether you may change it. */ mine: boolean; test: boolean; legalHold: boolean; /** Was just sent and can still be taken back. */ undo: boolean }
export interface EnvelopeListDto { items: EnvelopeDto[]; total: number; page: number; pageSize: number; counts: { all: number; draft: number; awaiting: number; completed: number; stopped: number } }
export interface AuditEventDto { seq: number; type: string; actor: string; detail: string | null; ip: string | null; userAgent: string | null; createdAt: string }
export interface EnvelopeDocumentDto { id: string; name: string; pageCount: number; revision: number; mustAccept: boolean; fieldCounts: Record<string, number>; unassigned: number }
export interface EnvelopeDetailDto extends EnvelopeDto { message: string; revision: number; expiryDays: number; reminderDays: number | null; endReason: string | null; documents: EnvelopeDocumentDto[]; notary: NotaryDto[]; events: AuditEventDto[]; files: AttachmentDto[] }
/** A file a signer added to an attachment field. */
export interface AttachmentDto { id: string; name: string; sizeBytes: number; person: string }
export interface InboxItemDto { recipientId: string; title: string; sender: string; role: RecipientRole; sentAt: string; expiresAt: string | null; documentCount: number }
export interface NotificationDto { id: string; text: string; path: string; read: boolean; createdAt: string }

export interface SignDocumentDto { id: string; name: string; /** Has to be read and accepted before finishing. */ mustAccept: boolean; pages: PageInfo[]; fields: FieldInput[]; /** Filled by people who are done. */ filled: FieldInput[]; /** Empty fields of other people that this person's fields depend on. */ context: FieldInput[] }
export interface SignViewDto {
  /** CODE: email code needed. OPEN: can read and act. DONE: finished, others are not. COMPLETED: final files ready. CLOSED: stopped. */
  state: 'CODE' | 'OPEN' | 'DONE' | 'COMPLETED' | 'CLOSED';
  recipient: { name: string; email: string; role: RecipientRole; inPerson: boolean; language: Language; /** Which code is needed next, and where it goes. */ code: 'EMAIL' | 'SMS' | 'ID' | null; phoneEnd: string; /** How the ID check is going, when one is asked for. */ id?: IdCheckDto };
  test: boolean;
  brand: BrandDto | null;
  /** Whether this person has to name a witness, or is the witness of someone. */
  witness: { needed: boolean; of: string | null };
  /** Whether they can ask the AI about the documents. */
  ai: boolean;
  envelope: { title: string; message: string; sender: string; status: EnvelopeStatus; expiresAt: string | null } | null;
  consented: boolean;
  /** What this person filled in earlier, on any device, without finishing. */
  draft: FieldAnswer[];
  documents: SignDocumentDto[];
  /** Files this person added. */
  files: AttachmentDto[];
  signatures: SignatureDto[];
  /** Signatures from the person's own account, when they opened this while logged in. */
  saved: SignatureDto[];
}
export interface BrandDto { name: string; color: string; logoUrl: string | null }
export interface VerifyDto { valid: boolean; completedAt?: string; signedBy?: number }
