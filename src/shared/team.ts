import { z } from 'zod';
import { displayName, type EnvelopeDto } from './envelopes';
import { documentName, email, line, optionalEmail, tags, token } from './schemas';

export const role = z.enum(['OWNER', 'ADMIN', 'MEMBER', 'VIEWER']);
export type Role = z.infer<typeof role>;
export const ROLES: Record<Role, { name: string; about: string }> = {
  OWNER: { name: 'Owner', about: 'Does everything, including billing and handing over the team' },
  ADMIN: { name: 'Admin', about: 'Sees all documents, manages people, brand and reports' },
  MEMBER: { name: 'Member', about: 'Sends documents, and sees their own and shared ones' },
  VIEWER: { name: 'Viewer', about: 'Reads shared documents, and cannot send' },
};
/** What each role may do. `self` is your own account and needs no role. */
export const PERMISSIONS = {
  self: ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'],
  view: ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'],
  send: ['OWNER', 'ADMIN', 'MEMBER'],
  team: ['OWNER', 'ADMIN'],
  brand: ['OWNER', 'ADMIN'],
  reports: ['OWNER', 'ADMIN'],
  /** Catalogue, approval rules, sales figures and refunds. */
  sales: ['OWNER', 'ADMIN'],
  billing: ['OWNER'],
  transfer: ['OWNER'],
} as const satisfies Record<string, readonly Role[]>;
export type Permission = keyof typeof PERMISSIONS;
export const can = (r: Role, p: Permission) => (PERMISSIONS[p] as readonly Role[]).includes(r);
export const permissionsOf = (r: Role) => (Object.keys(PERMISSIONS) as Permission[]).filter((p) => can(r, p));
/** Owners and admins see everything in the workspace. */
export const seesAll = (r: Role) => r === 'OWNER' || r === 'ADMIN';
/** Admins manage members and viewers. Only the owner manages admins. */
export const canManage = (me: Role, them: Role) => (me === 'OWNER' && them !== 'OWNER') || (me === 'ADMIN' && (them === 'MEMBER' || them === 'VIEWER'));

export const planName = z.enum(['FREE', 'PERSONAL', 'STANDARD', 'BUSINESS', 'ENTERPRISE']);
export type PlanName = z.infer<typeof planName>;
/** null means no limit. */
export const planLimits = z.strictObject({
  users: z.number().int().min(1).nullable(), documents: z.number().int().min(1).nullable(), templates: z.number().int().min(0).nullable(),
  reminders: z.boolean(), teams: z.boolean(), branding: z.boolean(), inPerson: z.boolean(), bulk: z.boolean(), webForms: z.boolean(), attachments: z.boolean(), routing: z.boolean(), proposals: z.boolean(), cpq: z.boolean(), api: z.boolean(), sms: z.boolean(), enterprise: z.boolean(),
  /** AI requests a month. */
  ai: z.number().int().min(0),
});
export type PlanLimits = z.infer<typeof planLimits>;
export type Feature = { [K in keyof PlanLimits]: PlanLimits[K] extends boolean ? K : never }[keyof PlanLimits];
const off = { reminders: false, teams: false, branding: false, inPerson: false, bulk: false, webForms: false, attachments: false, routing: false, proposals: false, cpq: false, api: false, sms: false, enterprise: false, ai: 0 };
const standard = { ...off, reminders: true, teams: true, branding: true, inPerson: true };
/** Starting values. Rows in the PlanSetting table replace them without new code. */
export const DEFAULT_PLANS: Record<PlanName, PlanLimits> = {
  FREE: { ...off, users: 1, documents: 3, templates: 1 },
  PERSONAL: { ...off, reminders: true, users: 1, documents: 25, templates: 5 },
  STANDARD: { ...standard, users: 50, documents: null, templates: null },
  BUSINESS: { ...standard, bulk: true, webForms: true, attachments: true, routing: true, proposals: true, api: true, sms: true, ai: 100, users: 50, documents: null, templates: null },
  ENTERPRISE: { ...standard, bulk: true, webForms: true, attachments: true, routing: true, proposals: true, cpq: true, api: true, sms: true, enterprise: true, ai: 1000, users: null, documents: null, templates: null },
};
export const PLAN_TITLES: Record<PlanName, string> = { FREE: 'Free', PERSONAL: 'Personal', STANDARD: 'Standard', BUSINESS: 'Business', ENTERPRISE: 'Enterprise' };
export const FEATURE_TEXT: Record<Feature, string> = { reminders: 'Automatic reminders', teams: 'Team members and roles', branding: 'Your logo and colours', inPerson: 'In-person signing', bulk: 'Bulk send', webForms: 'Public forms', attachments: 'File attachments from signers', routing: 'Signing groups, conditions and delays', proposals: 'Proposals, quotes and payments', cpq: 'Bundles, volume prices and discount limits', api: 'API, webhooks, automations and connected apps', sms: 'Text messages, WhatsApp, ID checks and notaries', enterprise: 'Single sign on, retention rules and own domains' };
/** For a sentence that starts with one of the texts above. */
export const featureVerb = (f: Feature) => (f === 'bulk' || f === 'inPerson' ? 'is' : 'are');
export const TRIAL_DAYS = 14;
export const paidPlan = z.enum(['PERSONAL', 'STANDARD', 'BUSINESS']);
export type PaidPlan = z.infer<typeof paidPlan>;
export interface PlanDto { name: PlanName; status: 'free' | 'trial' | 'active' | 'past_due'; limits: PlanLimits; seats: number | null; sentThisMonth: number; trialEndsAt: string | null }

export const inviteBody = z.strictObject({ email, role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']) });
export const memberParams = z.strictObject({ userId: z.uuid() });
export const memberRoleBody = z.strictObject({ role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']) });
export const removeMemberBody = z.strictObject({ transferTo: z.uuid() });
export const transferBody = z.strictObject({ userId: z.uuid(), password: z.string().min(1, 'Enter your password').max(200) });
export const inviteTokenBody = z.strictObject({ token });
export const switchBody = z.strictObject({ workspaceId: z.uuid() });
export const workspaceBody = z.strictObject({ name: line(80).pipe(z.string().min(1, 'Enter a name')) });
export const delegationBody = z.strictObject({ name: line(80).pipe(z.string().min(1, 'Enter a name')), email, from: z.iso.date(), until: z.iso.date(), /** getTimezoneOffset() of the browser, so days start at their own midnight. */ zone: z.number().int().min(-840).max(720).default(0) }).refine((d) => d.until >= d.from, { message: 'The last day is before the first', path: ['until'] });

export const folderKind = z.enum(['DOCUMENT', 'TEMPLATE']);
export type FolderKind = z.infer<typeof folderKind>;
export const folderQuery = z.strictObject({ kind: folderKind });
export const folderBody = z.strictObject({ name: line(60).pipe(z.string().min(1, 'Enter a name')), kind: folderKind, shared: z.boolean().default(false) });
export const updateFolderBody = z.strictObject({ name: line(60).pipe(z.string().min(1, 'Enter a name')), shared: z.boolean() });
export const organiseBody = z.strictObject({ folderId: z.uuid().nullable().optional(), tags: tags.optional() });
export const searchQuery = z.strictObject({ q: z.string().trim().min(1).max(200) });

export const listQuery = z.strictObject({ q: z.string().trim().max(200).optional(), page: z.coerce.number().int().min(1).max(10_000).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(25) });
export const contactBody = z.strictObject({ name: line(80).pipe(z.string().min(1, 'Enter a name')), email, company: line(100).default('') });
/** A list of people from a spreadsheet, with the names of the columns in the first row. */
export const MAX_CONTACT_ROWS = 2000;
export const importContactsBody = z.strictObject({ csv: z.string().min(1, 'Choose a CSV file').max(1_000_000) });
export interface ImportContactsDto { added: number; known: number; skipped: { line: number; reason: string }[] }
export const groupBody = z.strictObject({
  name: line(60).pipe(z.string().min(1, 'Enter a name')),
  members: z.array(z.strictObject({ name: line(80).pipe(z.string().min(1, 'Enter a name')), email })).min(1, 'Add at least one person').max(20).refine((m) => new Set(m.map((x) => x.email)).size === m.length, 'The same person is in the group twice'),
});

/** Fills the empty roles of a template. */
export const useTemplateBody = z.strictObject({ people: z.array(z.strictObject({ id: z.uuid(), name: line(80), email: optionalEmail })).max(30).default([]) });
export const saveTemplateBody = z.strictObject({ title: documentName });

export const MAX_BULK_ROWS = 1000;
export const bulkBody = z.strictObject({ templateId: z.uuid(), csv: z.string().min(1, 'Choose a CSV file').max(3_000_000) });
export const startBulkBody = z.strictObject({ templateId: z.uuid(), name: documentName, csv: z.string().min(1).max(3_000_000) });
export const bulkRowsQuery = z.strictObject({ view: z.enum(['all', 'failed']).default('all'), page: z.coerce.number().int().min(1).max(10_000).default(1) });

export const webFormBody = z.strictObject({ templateId: z.uuid(), title: documentName, intro: z.string().trim().max(500).default(''), maxUses: z.number().int().min(1).max(100_000).nullable().default(null) });
export const updateWebFormBody = z.strictObject({ active: z.boolean() });
export const slugParams = z.strictObject({ slug: z.string().regex(/^[A-Za-z0-9_-]{22}$/) });
export const startWebFormBody = z.strictObject({ name: line(80).pipe(z.string().min(1, 'Enter your name')), email });

export const brandBody = z.strictObject({ name: line(80), color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #1D4F8C'), emailText: z.string().trim().max(500).default('') });
export const brandLogoBody = z.strictObject({ image: z.base64().min(1).max(3_000_000) });
const day = z.iso.date();
export const reportQuery = z.strictObject({ from: day, to: day }).refine((q) => q.to >= q.from && Date.parse(q.to) - Date.parse(q.from) <= 366 * 86_400_000, { message: 'Choose up to one year', path: ['to'] });
export const checkoutBody = z.strictObject({ plan: paidPlan, seats: z.number().int().min(1).max(50) });

/** Readable text colour on a brand colour. */
export function textOn(hex: string): '#FFFFFF' | '#0F0F0F' {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#0F0F0F' : '#FFFFFF';
}

export interface MemberDto { userId: string; name: string; email: string; role: Role; joinedAt: string; /** Over the number of paid seats, so read-only until there is room. */ paused: boolean }
export interface InviteDto { id: string; email: string; role: Role; expiresAt: string }
export interface TeamDto { name: string; members: MemberDto[]; invites: InviteDto[]; seats: number | null }
export interface InviteViewDto { workspace: string; invitedBy: string; email: string; role: Role }
export interface FolderDto { id: string; name: string; kind: FolderKind; shared: boolean; count: number; mine: boolean }
export interface ContactDto { id: string; name: string; email: string; company: string }
export interface GroupDto { id: string; name: string; members: { name: string; email: string }[] }
export interface BulkPreviewDto { columns: { name: string; use: string | null }[]; expected: string[]; rows: { line: number; cells: string[]; error: string | null }[]; good: number; bad: number; documentsLeft: number | null }
export interface BulkJobDto { id: string; name: string; status: 'RUNNING' | 'DONE'; total: number; sent: number; failed: number; createdAt: string }
export interface BulkRowDto { line: number; cells: Record<string, string>; status: 'WAITING' | 'SENT' | 'FAILED'; error: string | null; envelopeId: string | null }
export interface WebFormDto { id: string; slug: string; title: string; intro: string; templateId: string; templateTitle: string; active: boolean; uses: number; maxUses: number | null; createdAt: string }
export interface PublicFormDto { title: string; intro: string; sender: string; brand: import('./envelopes').BrandDto | null }
export interface BrandSettingsDto { name: string; color: string; emailText: string; logoUrl: string | null }
export interface ReportRow { userId: string; name: string; sent: number; completed: number; declined: number; waiting: number; hoursToComplete: number | null }
export interface ReportDto { rows: ReportRow[]; total: Omit<ReportRow, 'userId' | 'name'>; days: { day: string; sent: number; completed: number }[] }
export interface PriceDto { plan: PaidPlan; amount: number; currency: string; interval: string }
export interface BillingDto { connected: boolean; plan: PlanDto; hasSubscription: boolean; cancelAt: string | null; renewsAt: string | null; prices: PriceDto[]; invoices: { id: string; number: string | null; date: string; amount: number; currency: string; status: string; url: string | null }[] }
export interface SearchDto { documents: { id: string; name: string; snippet: string | null; envelopeId: string | null }[]; envelopes: { id: string; title: string; status: EnvelopeDto['status'] }[]; contacts: ContactDto[] }

/** The columns a bulk file needs for a template: name and email per role, then any field with a name. */
export function bulkColumns(people: { id: string; name: string; email: string; roleName: string; groupId: string | null; inPerson: boolean; witnessForId?: string | null }[], labels: string[]): { header: string; use: { person: string; part: 'name' | 'email' } | { label: string } }[] {
  const open = people.filter((p) => !p.witnessForId && !p.groupId && (!p.name || !p.email));
  const one = open.length === 1;
  return [
    ...open.flatMap((p) => (['name', 'email'] as const).map((part) => ({ header: one ? (part === 'name' ? 'Name' : 'Email') : `${displayName(p)} ${part}`, use: { person: p.id, part } }))),
    ...[...new Set(labels.filter(Boolean))].map((l) => ({ header: l, use: { label: l } })),
  ];
}
