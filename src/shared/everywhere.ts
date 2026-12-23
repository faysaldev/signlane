import { z } from 'zod';
import { completeBody } from './envelopes';
import { createSignatureBody } from './schemas';

// ---------- Apps that are connected with a code: Gmail, Outlook, Word ----------
export const linkedApp = z.enum(['GMAIL', 'OUTLOOK', 'WORD']);
export type LinkedApp = z.infer<typeof linkedApp>;
export const LINKED_APPS: Record<LinkedApp, string> = { GMAIL: 'Gmail', OUTLOOK: 'Outlook', WORD: 'Word' };
/** Without letters and digits that look alike. */
export const LINK_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const linkCode = z.string().trim().toUpperCase().transform((v) => v.replace(/[\s-]/g, '')).pipe(z.string().regex(/^[2-9A-HJ-NP-Z]{8}$/, 'Enter the 8 characters from SignLane'));
export const newLinkCodeBody = z.strictObject({ app: linkedApp });
export const useLinkCodeBody = z.strictObject({ app: z.enum(['OUTLOOK', 'WORD']), code: linkCode });
export interface LinkCodeDto { code: string; expiresAt: string }
export interface AppLoginDto { id: string; app: LinkedApp; account: string; createdAt: string; lastUsedAt: string | null }
export interface AddinsDto { items: AppLoginDto[]; /** Whether whoever runs the app has set up the Gmail add-on. */ gmail: boolean }

// ---------- Passkeys: Face ID, fingerprint or a security key ----------
const b64 = z.string().max(20_000).regex(/^[\w-]+$/);
const credential = { id: b64, rawId: b64, type: z.literal('public-key'), authenticatorAttachment: z.string().max(40).nullish(), clientExtensionResults: z.record(z.string(), z.unknown()).default({}) };
export const passkeyOptionsBody = z.strictObject({ password: z.string().min(1, 'Enter your password').max(200) });
export const passkeyBody = z.strictObject({ name: z.string().trim().min(1, 'Enter a name').max(60), response: z.object({ ...credential, response: z.object({ clientDataJSON: b64, attestationObject: b64, transports: z.array(z.string().max(20)).max(10).optional() }) }) });
export const passkeyLoginBody = z.strictObject({ challengeId: z.uuid(), response: z.object({ ...credential, response: z.object({ clientDataJSON: b64, authenticatorData: b64, signature: b64, userHandle: b64.nullish() }) }) });
export interface PasskeyDto { id: string; name: string; createdAt: string; lastUsedAt: string | null }

// ---------- Alerts on a phone or computer ----------
export const deviceBody = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('WEB'), endpoint: z.url().max(1000), p256dh: b64.max(200), auth: b64.max(100), name: z.string().trim().max(60).default('') }),
  z.strictObject({ kind: z.literal('APP'), token: z.string().min(20).max(1000).regex(/^[\w:.-]+$/), name: z.string().trim().max(60).default('') }),
]);
export const deviceGoneBody = z.strictObject({ address: z.string().min(1).max(1000) });
export interface DeviceDto { id: string; name: string; createdAt: string }
export interface DevicesDto { items: DeviceDto[]; /** The public half of this server's key, which browsers need. */ key: string }

// ---------- Signing without internet ----------
export const MAX_OFFLINE_DAYS = 7;
/** Only answers and drawn signatures wait on the phone. The server checks them all again and makes the PDF. */
export const offlineBody = completeBody.extend({
  submissionId: z.uuid(), signedAt: z.iso.datetime(),
  images: z.array(createSignatureBody.extend({ id: z.uuid(), image: z.base64().min(1).max(400_000) })).max(12).default([]),
});
export type OfflineAnswers = z.input<typeof offlineBody>;

// ---------- ID checks and notaries ----------
export type CheckStatus = 'WAITING' | 'PASSED' | 'FAILED';
export interface IdCheckDto { status: CheckStatus | 'NONE'; /** Why it did not work, in one sentence. */ problem: string | null; triesLeft: number }
export const notaryBody = z.strictObject({ documentId: z.uuid(), recipientId: z.uuid() });
export interface NotaryDto { id: string; document: string; person: string; status: 'WAITING' | 'DONE' | 'FAILED' | 'CANCELLED'; detail: string; createdAt: string; endedAt: string | null }
export interface PartnersDto { identity: string | null; notary: string | null }
/** Whether the name on an ID can belong to this person. null when they are written in different alphabets, so nobody can tell. */
export function sameName(typed: string, onId: string): boolean | null {
  const words = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/æ/g, 'ae').replace(/đ/g, 'd').split(/[^\p{L}]+/u).filter(Boolean);
  const a = words(typed), b = words(onId), latin = (l: string[]) => l.every((w) => /^\p{Script=Latin}+$/u.test(w));
  if (!a.length || !b.length || latin(a) !== latin(b)) return null;
  // Middle names are often left out, on either side. First and last have to be there.
  const has = (x: string[], y: string[]) => x.includes(y[0]!) && x.includes(y.at(-1)!);
  return has(b, a) || has(a, b);
}
