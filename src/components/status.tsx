import type { DocumentDto, EnvelopeStatus, ProposalStatus } from '@/shared';
import { cn } from 'cn';

export type VisualStatus = 'signed' | 'draft' | 'working' | 'awaiting' | 'failed' | 'review' | 'stopped';
export const STATUS: Record<VisualStatus, { label: string; dot: string; strong: string; pale: string }> = {
  signed: { label: 'Signed', dot: '#20C45D', strong: '#D5F29E', pale: '#F9FCF4' },
  draft: { label: 'Draft', dot: '#9F9FA9', strong: '#FED2B8', pale: '#FEF9F6' },
  working: { label: 'Signing', dot: '#F39E0B', strong: '#C2DAF7', pale: '#F9FAFF' },
  awaiting: { label: 'Awaiting', dot: '#F39E0B', strong: '#C2DAF7', pale: '#F9FAFF' },
  stopped: { label: 'Stopped', dot: '#6B6B66', strong: '#DEDED8', pale: '#F8F8F8' },
  failed: { label: 'Try again', dot: '#C62F36', strong: '#F7CFCB', pale: '#FEF8F7' },
  review: { label: 'In review', dot: '#895BF4', strong: '#D8CBF9', pale: '#FAF9FE' },
};
interface Shown { status: VisualStatus; label: string }
const ENVELOPE: Record<EnvelopeStatus, Shown> = {
  DRAFT: { status: 'draft', label: 'Draft' }, SCHEDULED: { status: 'review', label: 'Scheduled' }, SENT: { status: 'awaiting', label: 'Awaiting' }, FINISHING: { status: 'working', label: 'Finishing' }, FAILED: { status: 'failed', label: 'Needs a retry' },
  TEMPLATE: { status: 'review', label: 'Template' }, COMPLETED: { status: 'signed', label: 'Completed' }, DECLINED: { status: 'failed', label: 'Declined' }, VOIDED: { status: 'stopped', label: 'Cancelled' }, EXPIRED: { status: 'stopped', label: 'Expired' },
};
export const envelopeStatus = (s: EnvelopeStatus): Shown => ENVELOPE[s];
const PROPOSAL: Record<ProposalStatus, Shown> = {
  DRAFT: { status: 'draft', label: 'Draft' }, IN_REVIEW: { status: 'review', label: 'In review' }, APPROVED: { status: 'review', label: 'Ready to send' }, SENT: { status: 'awaiting', label: 'Sent' }, ACCEPTED: { status: 'signed', label: 'Won' },
  DECLINED: { status: 'failed', label: 'Declined' }, EXPIRED: { status: 'stopped', label: 'Expired' }, WITHDRAWN: { status: 'stopped', label: 'Withdrawn' }, TEMPLATE: { status: 'review', label: 'Template' },
};
export const proposalStatus = (s: ProposalStatus): Shown => PROPOSAL[s];
/** A document in an envelope shows how the envelope is doing. */
export function documentStatus(d: Pick<DocumentDto, 'status' | 'envelope'>): Shown {
  if (d.envelope && d.status !== 'COMPLETED') return ENVELOPE[d.envelope.status];
  const status = ({ COMPLETED: 'signed', DRAFT: 'draft', PROCESSING: 'working', FAILED: 'failed' } as const)[d.status];
  return { status, label: STATUS[status].label };
}
export const documentHref = (d: Pick<DocumentDto, 'id' | 'status' | 'envelope'>) => (d.envelope && d.status !== 'COMPLETED' ? `/envelopes/${d.envelope.id}` : `/documents/${d.id}`);
export function StatusPill({ status, className, label }: { status: VisualStatus; className?: string; label?: string }) {
  const s = STATUS[status];
  return <span className={cn('inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/60 px-2.5 py-1 text-xs font-medium', className)}><span className="size-1.5 rounded-full" style={{ background: s.dot }} />{label ?? s.label}</span>;
}
export const cardGradient = (status: VisualStatus) => `linear-gradient(205deg, ${STATUS[status].strong} 8%, ${STATUS[status].pale} 88%)`;
