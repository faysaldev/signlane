import type { PartnersDto } from './everywhere';
import { CURRENCIES, type Currency, type PriceItem } from './money';
import { z } from 'zod';
import { language, type Language } from './i18n';
import { recipientRole } from './envelopes';
import { documentName, email, fieldOptions, fieldType, line, optionalEmail, phone, tags } from './schemas';

// ---------- API keys ----------
export const SCOPES = {
  'documents:read': 'Read documents and download files', 'documents:write': 'Upload documents',
  'envelopes:read': 'Read envelopes, people and activity', 'envelopes:write': 'Make and change drafts', 'envelopes:send': 'Send, remind and cancel',
  'signing:embed': 'Open signing and editing inside another site', 'templates:read': 'Read templates', 'proposals:read': 'Read proposals', 'webhooks:manage': 'Manage webhooks',
} as const;
export type Scope = keyof typeof SCOPES;
export const scope = z.enum(Object.keys(SCOPES) as [Scope, ...Scope[]]);
export const apiKeyBody = z.strictObject({
  name: line(60).pipe(z.string().min(1, 'Enter a name')), test: z.boolean().default(false),
  scopes: z.array(scope).min(1, 'Choose at least one permission').transform((x) => [...new Set(x)]), days: z.number().int().min(1).max(730).nullable().default(null),
});
export interface ApiKeyDto { id: string; name: string; prefix: string; scopes: Scope[]; test: boolean; by: string; lastUsedAt: string | null; expiresAt: string | null; createdAt: string }

// ---------- Events, webhooks and automations ----------
export const EVENTS = {
  'envelope.sent': 'An envelope is sent', 'envelope.opened': 'Someone opens an envelope', 'envelope.person_finished': 'Someone signs or approves', 'envelope.completed': 'Everyone finished',
  'envelope.declined': 'Someone declines', 'envelope.cancelled': 'An envelope is cancelled', 'envelope.expired': 'An envelope expires',
  'proposal.sent': 'A proposal is sent', 'proposal.opened': 'A client opens a proposal', 'proposal.accepted': 'A proposal is accepted', 'proposal.declined': 'A proposal is declined', 'payment.received': 'A payment arrives',
} as const;
export type EventType = keyof typeof EVENTS;
export const eventType = z.enum(Object.keys(EVENTS) as [EventType, ...EventType[]]);
export const EVENT_OF: Record<string, EventType> = { SENT: 'envelope.sent', OPENED: 'envelope.opened', SIGNED: 'envelope.person_finished', APPROVED: 'envelope.person_finished', COMPLETED: 'envelope.completed', DECLINED: 'envelope.declined', VOIDED: 'envelope.cancelled', EXPIRED: 'envelope.expired' };
export interface EventPerson { id: string; name: string; email: string; role: string; status: string; completedAt: string | null }
/** What webhooks carry in `data` and automations can use. */
export interface EventData {
  object: 'envelope' | 'proposal'; id: string; title: string; status: string; tags?: string[]; templateId?: string | null; sender: { name: string; email: string }; people: EventPerson[]; actor: string; detail: string | null;
  /** Proposals only, in the smallest unit of the currency. */
  value?: number; currency?: string;
}
export const webhookUrl = z.string().trim().max(2000).pipe(z.url({ protocol: /^https?$/, error: 'Enter a full address, starting with https://' })).refine((u) => { const x = new URL(u); return !x.username && !x.password && !x.hash; }, 'Leave out user names, passwords and #');
export const webhookBody = z.strictObject({ url: webhookUrl, events: z.array(eventType).min(1, 'Choose at least one event').transform((x) => [...new Set(x)]), test: z.boolean().default(false) });
export const updateWebhookBody = z.strictObject({ url: webhookUrl.optional(), events: z.array(eventType).min(1).optional(), active: z.boolean().optional() });
export interface WebhookDto { id: string; url: string; events: EventType[]; test: boolean; active: boolean; failingSince: string | null; createdAt: string }
export interface DeliveryDto { id: string; type: string; status: 'WAITING' | 'SENT' | 'FAILED'; attempts: number; nextAt: string | null; responseCode: number | null; response: string | null; createdAt: string; body: string }

const text = (max: number) => z.string().trim().min(1, 'Write something').max(max);
export const STORES = { google: 'Google Drive', dropbox: 'Dropbox', onedrive: 'OneDrive' } as const;
export type Store = keyof typeof STORES;
export const store = z.enum(['google', 'dropbox', 'onedrive']);
export const automationAction = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('notify'), userId: z.uuid(), text: text(300) }),
  z.strictObject({ type: z.literal('email'), to: z.union([z.literal('sender'), z.literal('people'), email]), subject: line(200).pipe(z.string().min(1, 'Enter a subject')), text: text(3000) }),
  z.strictObject({ type: z.literal('tag'), tag: line(40).pipe(z.string().min(1, 'Enter a tag')) }),
  z.strictObject({ type: z.literal('folder'), folderId: z.uuid() }),
  z.strictObject({ type: z.literal('contract'), months: z.number().int().min(1).max(120), renews: z.boolean(), noticeDays: z.number().int().min(0).max(180) }),
  z.strictObject({ type: z.literal('template'), templateId: z.uuid() }),
  z.strictObject({ type: z.literal('save'), store, folder: line(200).default('') }),
  z.strictObject({ type: z.literal('slack'), channel: line(100).pipe(z.string().min(1, 'Choose a channel')), text: text(2000) }),
  z.strictObject({ type: z.literal('hubspot'), text: text(2000) }),
  z.strictObject({ type: z.literal('salesforce'), text: text(2000) }),
]);
export type AutomationAction = z.infer<typeof automationAction>;
export type ActionType = AutomationAction['type'];
export const ACTIONS: Record<ActionType, string> = { notify: 'Tell someone in the team', email: 'Send an email', tag: 'Add a tag', folder: 'Move to a folder', contract: 'Add to contracts', template: 'Send another envelope', save: 'Save the signed PDF', slack: 'Post in Slack', hubspot: 'Add a note in HubSpot', salesforce: 'Add a task in Salesforce' };
/** Which triggers an action makes sense for. */
export const actionFits = (a: ActionType, t: EventType) => (a === 'tag' || a === 'folder' ? t.startsWith('envelope.') : a === 'contract' || a === 'save' ? t === 'envelope.completed' : a === 'template' ? t === 'envelope.completed' || t === 'proposal.accepted' : true);
export const automationCondition = z.discriminatedUnion('field', [
  z.strictObject({ field: z.literal('title'), value: line(200).pipe(z.string().min(1, 'Enter some words')) }), z.strictObject({ field: z.literal('tag'), value: line(40).pipe(z.string().min(1, 'Enter a tag')) }),
  z.strictObject({ field: z.literal('template'), value: z.uuid('Choose a template') }), z.strictObject({ field: z.literal('value'), value: z.number().int().min(0).max(1e13) }),
]);
export type AutomationCondition = z.infer<typeof automationCondition>;
export function conditionsMet(conditions: AutomationCondition[], d: EventData): boolean {
  return conditions.every((c) => (c.field === 'title' ? d.title.toLowerCase().includes(c.value.toLowerCase()) : c.field === 'tag' ? !!d.tags?.includes(c.value) : c.field === 'template' ? d.templateId === c.value
    // The limit is stored with two decimals, whatever the proposal's currency.
    : (d.value ?? 0) * 100 >= c.value * 10 ** (CURRENCIES[d.currency as Currency] ?? 2)));
}
export const automationBody = z.strictObject({ name: line(80).pipe(z.string().min(1, 'Enter a name')), active: z.boolean().default(true), trigger: eventType, conditions: z.array(automationCondition).max(10).default([]), actions: z.array(automationAction).min(1, 'Add at least one step').max(10) })
  .superRefine((a, ctx) => { a.actions.forEach((x, i) => { if (!actionFits(x.type, a.trigger)) ctx.addIssue({ code: 'custom', message: `“${ACTIONS[x.type]}” does not work with this start`, path: ['actions', i, 'type'] }); }); });
export type AutomationInput = z.infer<typeof automationBody>;
export interface AutomationDto extends AutomationInput { id: string; by: string; runs: number; failed: number; lastRunAt: string | null }
export interface RunDto { id: string; subject: string; status: 'WAITING' | 'DONE' | 'FAILED'; steps: { action: ActionType; ok: boolean; note: string }[]; createdAt: string }
/** What an automation would do with something that already happened. Nothing is done. */
export interface AutomationTestDto { /** Null when nothing of this kind happened yet. */ subject: string | null; matches: boolean; steps: { action: ActionType; text: string }[] }
export const AUTOMATION_VARIABLES = { title: 'Title', status: 'Status', sender: 'Sender', people: 'Everyone on it', actor: 'Who did it', link: 'Link for your team' } as const;
export const fillText = (t: string, v: Record<string, string>) => t.replace(/\{\{\s*([a-z]+)\s*\}\}/g, (whole, k: string) => (Object.hasOwn(v, k) ? v[k]! : whole));

// ---------- Integrations ----------
export const PROVIDERS = {
  google: { name: 'Google Drive', about: 'Bring in files and save signed PDFs' }, dropbox: { name: 'Dropbox', about: 'Bring in files and save signed PDFs' }, onedrive: { name: 'OneDrive', about: 'Bring in files and save signed PDFs' },
  slack: { name: 'Slack', about: 'Post in a channel when something happens' }, hubspot: { name: 'HubSpot', about: 'Add notes to contacts by email address' }, salesforce: { name: 'Salesforce', about: 'Add tasks to contacts by email address' },
  quickbooks: { name: 'QuickBooks', about: 'Turn accepted proposals into invoices' }, xero: { name: 'Xero', about: 'Turn accepted proposals into draft invoices' },
} as const;
export type Provider = keyof typeof PROVIDERS;
export const provider = z.enum(Object.keys(PROVIDERS) as [Provider, ...Provider[]]);
export const providerParams = z.strictObject({ provider });
export interface IntegrationDto { provider: Provider; /** Whether whoever runs the app has set up its keys. */ available: boolean; account: string | null; connectedBy: string | null; error: string | null }
export const cloudFilesQuery = z.strictObject({ q: z.string().trim().max(200).default('') });
export const importFileBody = z.strictObject({ fileId: z.string().min(1).max(500) });
export interface CloudFileDto { id: string; name: string; modifiedAt: string | null }

// ---------- AI ----------
export const AI_KINDS = { summary: 'Summary', fields: 'Fields', contract: 'Contract details', risks: 'Points to check', review: 'Your rules', ask: 'Ask', search: 'Ask all files', proposal: 'Proposal draft' } as const;
export type AiKind = keyof typeof AI_KINDS;
const aiQuestion = z.string().trim().min(3, 'Write a question').max(500, 'Use at most 500 characters');
export const aiDocumentBody = z.strictObject({ documentId: z.uuid(), kind: z.enum(['summary', 'fields', 'contract', 'risks', 'review', 'ask']), question: aiQuestion.optional() }).refine((b) => (b.kind === 'ask') === !!b.question, { message: 'Write a question', path: ['question'] });
export const aiSearchBody = z.strictObject({ question: aiQuestion });
/** From a signer. Without a question they get a summary. */
export const signerAiBody = z.strictObject({ documentId: z.uuid(), question: aiQuestion.nullable().default(null), language: language });
export const MAX_SIGNER_AI = 15;
export const reviewRuleBody = z.strictObject({ title: line(100).pipe(z.string().min(1, 'Enter a name')), rule: z.string().trim().min(5, 'Say what you accept').max(1000), wording: z.string().trim().max(3000).default('') });
export type ReviewRuleDto = z.output<typeof reviewRuleBody> & { id: string };
export const aiProposalBody = z.strictObject({ about: z.string().trim().min(20, 'Write at least a sentence or two').max(12_000), /** Adds lines from the catalogue. */ prices: z.boolean().default(false), tone: z.enum(['friendly', 'formal', 'short']).default('friendly') });
export const aiQuery = z.strictObject({ documentId: z.uuid() });
export const decideAiBody = z.strictObject({ accepted: z.boolean() });
/** Shown with a tick when the words really are in the document. */
export interface Quoted { quote: string; page: number | null; found: boolean }
export interface AiSummary { summary: string; points: ({ text: string } & Quoted)[] }
export interface AiFields { people: string[]; fields: { type: 'SIGNATURE' | 'INITIALS' | 'DATE' | 'TEXT' | 'CHECKBOX'; person: number; label: string; required: boolean; page: number; xPct: number; yPct: number; wPct: number; hPct: number }[] }
export interface AiContract { title: string; parties: ({ name: string; role: string } & Quoted)[]; startsOn: ({ date: string } & Quoted) | null; endsOn: ({ date: string } & Quoted) | null; renews: ({ value: boolean } & Quoted) | null; noticeDays: ({ value: number } & Quoted) | null; value: ({ amount: number; currency: string } & Quoted) | null; law: ({ text: string } & Quoted) | null }
export interface AiRisks { risks: ({ level: 'high' | 'medium' | 'low'; title: string; why: string; ask: string } & Quoted)[] }
/** Lines carry the prices of the catalogue, never a price from the AI. `asked` is the discount in the notes when it was over the team's limit. */
export interface AiProposal { title: string; sections: { heading: string; paragraphs: string[]; bullets: string[] }[]; currency?: Currency; lines?: { item: PriceItem; asked: number | null }[]; maxDiscount?: number | null }
export interface AiReview { items: ({ title: string; status: 'ok' | 'differs' | 'missing'; why: string; wording: string } & Quoted)[] }
/** An answer without a passage we found in the document counts as no answer. */
export interface AiAnswer { answered: boolean; answer: string; passages: Quoted[] }
export interface AiSearch { answered: boolean; answer: string; passages: (Quoted & { documentId: string; envelopeId: string | null; name: string })[]; /** How many files were looked at closely. */ files: number }
export interface AiResults { summary: AiSummary; fields: AiFields; contract: AiContract; risks: AiRisks; review: AiReview; ask: AiAnswer; search: AiSearch; proposal: AiProposal }
export interface SuggestionDto<K extends AiKind = AiKind> { id: string; kind: K; status: 'WORKING' | 'READY' | 'FAILED' | 'ACCEPTED' | 'DISMISSED'; result: AiResults[K] | null; question: string | null; error: string | null; createdAt: string; by: string }
export interface SignerAiDto { /** Questions this person can still ask. */ left: number; items: (SuggestionDto & { documentId: string })[] }
export interface AiStateDto { /** Keys are set up. */ available: boolean; /** The team switched it on. */ enabled: boolean; used: number; max: number; suggestions: SuggestionDto[] }

// ---------- Administration ----------
export const domainKind = z.enum(['LOGIN', 'SITE', 'EMAIL']);
export type DomainKind = z.infer<typeof domainKind>;
export const domainName = z.string().trim().toLowerCase().max(253).regex(/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'Enter a domain like example.com');
/** Anyone can have an address at these, so nobody can claim them. */
export const PUBLIC_MAIL = new Set(['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'yahoo.com', 'ymail.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'gmx.de', 'gmx.net', 'web.de', 'mail.com', 'yandex.com', 'yandex.ru', 'mail.ru', 'qq.com', '163.com', '126.com', 'zoho.com', 'fastmail.com', 'hey.com', 'tutanota.com']);
export const domainBody = z.strictObject({ kind: domainKind, domain: domainName, sender: optionalEmail.default('') }).superRefine((d, ctx) => {
  if (d.kind !== 'SITE' && PUBLIC_MAIL.has(d.domain)) ctx.addIssue({ code: 'custom', message: 'This domain is open to everyone, so it cannot belong to one team', path: ['domain'] });
  if (d.kind === 'EMAIL' && d.sender.split('@')[1] !== d.domain) ctx.addIssue({ code: 'custom', message: 'The address has to be at this domain', path: ['sender'] });
});
export interface DomainDto { id: string; kind: DomainKind; domain: string; sender: string | null; verified: boolean; records: { type: 'TXT' | 'CNAME'; name: string; value: string }[] }
const httpsUrl = (what: string) => z.url({ protocol: /^https?$/, error: `Enter the ${what}` }).max(2000);
export const ssoBody = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('OIDC'), issuer: httpsUrl('issuer address'), clientId: z.string().trim().min(1, 'Enter the client id').max(500), /** Left empty, the stored one stays. */ clientSecret: z.string().max(2000).default('') }),
  z.strictObject({ type: z.literal('SAML'), entryPoint: httpsUrl('sign in address'), idpIssuer: z.string().trim().min(1, 'Enter the identity provider id').max(1000), certificate: z.string().trim().min(100, 'Paste the certificate').max(20_000) }),
]);
export type SsoInput = z.infer<typeof ssoBody>;
export const ssoOptionsBody = z.strictObject({ enabled: z.boolean(), required: z.boolean(), createUsers: z.boolean(), defaultRole: z.enum(['ADMIN', 'MEMBER', 'VIEWER']) });
export interface SsoDto { type: 'OIDC' | 'SAML' | null; config: Record<string, string>; enabled: boolean; required: boolean; createUsers: boolean; defaultRole: 'ADMIN' | 'MEMBER' | 'VIEWER'; tested: boolean; callbackUrl: string; samlCallbackUrl: string; entityId: string; scimUrl: string; scimOn: boolean }
export const ssoStartBody = z.strictObject({ email });
export const ssoFinishBody = z.strictObject({ code: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });

export const originValue = z.string().trim().max(300).regex(/^https?:\/\/[^/\s?#@]+$/, 'Enter an address like https://app.example.com').transform((o) => new URL(o).origin);
export const settingsBody = z.strictObject({
  aiEnabled: z.boolean().optional(), aiSigners: z.boolean().optional(), requireTwoFactor: z.boolean().optional(), embedOrigins: z.array(originValue).max(20).optional(),
  retentionDays: z.number().int().min(30, 'Keep things for at least 30 days').max(3650).nullable().optional(), legalHold: z.boolean().optional(),
});
export interface SettingsDto { aiEnabled: boolean; aiSigners: boolean; aiAvailable: boolean; requireTwoFactor: boolean; embedOrigins: string[]; retentionDays: number | null; legalHold: boolean; deleteAt: string | null; smsAvailable: boolean; partners: PartnersDto }
export const newWorkspaceBody = z.strictObject({ name: line(80).pipe(z.string().min(1, 'Enter a name')) });
export const closeBody = z.strictObject({ password: z.string().min(1, 'Enter your password').max(200), confirm: z.string().max(200) });
export const holdBody = z.strictObject({ hold: z.boolean() });
export const adminLogQuery = z.strictObject({ before: z.string().regex(/^\d{1,18}$/).optional(), q: z.string().trim().max(100).optional() });
export interface AdminEventDto { id: string; type: string; text: string; actor: string; detail: string; ip: string | null; createdAt: string }
export interface ExportDto { id: string; status: 'WAITING' | 'DONE' | 'FAILED'; sizeBytes: number | null; createdAt: string; expiresAt: string | null }
export const ADMIN_TEXT: Record<string, string> = {
  INVITED: 'Invited someone', INVITE_WITHDRAWN: 'Withdrew an invitation', JOINED: 'Joined the team', ROLE_CHANGED: 'Changed a role', REMOVED: 'Removed someone', LEFT: 'Left the team', HANDED_OVER: 'Handed over the team', RENAMED: 'Renamed the team', BRAND_CHANGED: 'Changed the brand',
  KEY_CREATED: 'Made an API key', KEY_REVOKED: 'Revoked an API key', WEBHOOK_ADDED: 'Added a webhook', WEBHOOK_CHANGED: 'Changed a webhook', WEBHOOK_REMOVED: 'Removed a webhook', AUTOMATION_SAVED: 'Saved an automation', AUTOMATION_REMOVED: 'Removed an automation',
  CONNECTED: 'Connected an app', DISCONNECTED: 'Disconnected an app', SETTINGS_CHANGED: 'Changed settings', DOMAIN_ADDED: 'Added a domain', DOMAIN_VERIFIED: 'Confirmed a domain', DOMAIN_REMOVED: 'Removed a domain', SSO_SAVED: 'Changed single sign on', SCIM_CHANGED: 'Changed automatic accounts',
  PROVISIONED: 'Account added by the directory', DEPROVISIONED: 'Account removed by the directory', HOLD_ON: 'Put on legal hold', HOLD_OFF: 'Released from legal hold', ERASED: 'Deleted by the retention rule', EXPORTED: 'Exported all data', CLOSING: 'Scheduled the team for deletion', CLOSING_STOPPED: 'Stopped the deletion',
};

// ---------- Public API shapes ----------
const isoOrNull = z.iso.datetime().nullable();
export const v1Error = z.object({ error: z.object({ code: z.string(), message: z.string(), fields: z.record(z.string(), z.string()).optional() }) });
export const v1Document = z.object({ id: z.uuid(), name: z.string(), status: z.string(), pageCount: z.number().int(), createdAt: z.iso.datetime(), completedAt: isoOrNull, envelopeId: z.uuid().nullable() });
export const v1Person = z.object({ id: z.uuid(), name: z.string(), email: z.string(), role: recipientRole, roleName: z.string(), step: z.number().int(), status: z.string(), viewedAt: isoOrNull, completedAt: isoOrNull });
export const v1Envelope = z.object({ id: z.uuid(), title: z.string(), status: z.string(), test: z.boolean(), message: z.string(), tags: z.array(z.string()), createdAt: z.iso.datetime(), sentAt: isoOrNull, expiresAt: isoOrNull, endedAt: isoOrNull, endReason: z.string().nullable(), people: z.array(v1Person), documents: z.array(z.object({ id: z.uuid(), name: z.string(), pageCount: z.number().int() })) });
export type V1Envelope = z.infer<typeof v1Envelope>;
export const v1Event = z.object({ seq: z.number().int(), type: z.string(), actor: z.string(), detail: z.string().nullable(), createdAt: z.iso.datetime(), hash: z.string() });
export const v1Template = z.object({ id: z.uuid(), title: z.string(), roles: z.array(z.object({ id: z.uuid(), roleName: z.string(), role: recipientRole, step: z.number().int() })) });
export const v1Proposal = z.object({ id: z.uuid(), title: z.string(), status: z.string(), value: z.number().int(), currency: z.string(), client: z.object({ name: z.string(), email: z.string(), company: z.string() }), sentAt: isoOrNull, endedAt: isoOrNull });
export const v1Page = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item), total: z.number().int(), page: z.number().int() });
export const v1Query = z.strictObject({ page: z.coerce.number().int().min(1).max(10_000).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(25) });
export const v1EnvelopeQuery = v1Query.extend({ status: z.enum(['DRAFT', 'SCHEDULED', 'SENT', 'FINISHING', 'FAILED', 'COMPLETED', 'DECLINED', 'VOIDED', 'EXPIRED']).optional(), q: z.string().trim().max(200).optional() });
const pct = z.number().min(0).max(100);
export const delivery = z.enum(['EMAIL', 'SMS', 'WHATSAPP']);
export const v1CreateEnvelope = z.strictObject({
  title: documentName.pipe(line(200)).optional(), message: z.string().trim().max(1000).default(''), documentIds: z.array(z.uuid()).max(10).default([]), templateId: z.uuid().optional(),
  people: z.array(z.strictObject({
    /** With a template: which role this person takes. */
    roleName: line(60).default(''), name: line(80).pipe(z.string().min(1, 'Enter a name')), email, role: recipientRole.default('SIGNER'), step: z.number().int().min(1).max(30).default(1), emailCode: z.boolean().default(false), language: language.default('en'), phone: phone.default(''), delivery: delivery.default('EMAIL'), smsCode: z.boolean().default(false), idCheck: z.boolean().default(false),
    fields: z.array(z.strictObject({ document: z.number().int().min(0).max(9).default(0), type: fieldType, page: z.number().int().min(1).max(500), xPct: pct, yPct: pct, wPct: pct.min(0.2), hPct: pct.min(0.2), label: line(60).default(''), required: z.boolean().default(true), options: fieldOptions.default({}) })).max(200).default([]),
  })).max(30).default([]),
  tags: tags.default([]), expiryDays: z.number().int().min(1).max(365).default(30), reminderDays: z.number().int().min(1).max(30).nullable().default(null), send: z.boolean().default(false),
}).refine((b) => !!b.templateId !== b.documentIds.length > 0, { message: 'Give either documentIds or a templateId', path: ['documentIds'] });
export const v1SigningUrlBody = z.strictObject({ origin: originValue });
export const v1Url = z.object({ url: z.string(), expiresAt: z.iso.datetime() });
/** What the website needs to know about itself. Nothing here is secret. */
export interface SiteDto { appUrl: string; files: string }
/** What visitors write on the contact page. */
export const CONTACT_TOPICS = { QUESTION: 'A question before I start', HELP: 'Help with my account or a document', BILLING: 'Plans, payments and refunds', PRIVACY: 'Privacy and my data', SECURITY: 'A security problem', OTHER: 'Something else' } as const;
export const writeToUsBody = z.strictObject({ name: line(80).refine((v) => v.length > 0, 'Enter your name'), email, topic: z.enum(Object.keys(CONTACT_TOPICS) as [keyof typeof CONTACT_TOPICS]), message: z.string().trim().min(10, 'Write at least 10 characters').max(4000, 'Use at most 4000 characters') });
export const siteQuery = z.strictObject({ domain: z.string().trim().toLowerCase().max(253) });
