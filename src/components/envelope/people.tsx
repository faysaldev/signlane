import { displayName, personColor, type RecipientDto, type RecipientRole, type RecipientStatus } from '@/shared';
import { cn } from 'cn';
import { dateTime } from '@/lib/format';

export const ROLE: Record<RecipientRole, { label: string; hint: string }> = {
  SIGNER: { label: 'Signs', hint: 'Fills in fields and signs' }, APPROVER: { label: 'Approves', hint: 'Approves or declines, without fields' },
  VIEWER: { label: 'Views', hint: 'Can read it and does not hold anyone up' }, CC: { label: 'Gets a copy', hint: 'Receives the finished document' },
};
export function PersonAvatar({ name, position, done, className }: { name: string; position: number; done?: boolean; className?: string }) {
  const c = personColor(position), initials = name.trim().split(/\s+/).map((w) => [...w][0] ?? '').slice(0, 2).join('').toUpperCase();
  return <span aria-hidden className={cn('relative flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-medium ring-2 ring-white', className)} style={{ background: c.fill, color: c.ink }}>{initials || '?'}{done && <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white bg-[#20C45D]" />}</span>;
}
export const calledIn = (p: RecipientDto) => (p.groupId && p.groupName && !p.name ? p.groupName : displayName(p));
export function PeopleStack({ people }: { people: RecipientDto[] }) {
  if (!people.length) return <span className="text-muted-foreground">Nobody yet</span>;
  return <span role="img" aria-label={people.map(calledIn).join(', ')} title={people.map(calledIn).join(', ')} className="flex -space-x-2">{people.slice(0, 4).map((p) => <PersonAvatar key={p.id} name={calledIn(p)} position={p.position} done={p.status === 'COMPLETED'} />)}{people.length > 4 && <span className="flex size-9 items-center justify-center rounded-full bg-segment text-xs ring-2 ring-white">+{people.length - 4}</span>}</span>;
}
const DOT: Record<RecipientStatus, string> = { WAITING: '#9F9FA9', SENT: '#F39E0B', VIEWED: '#4F8FD0', COMPLETED: '#20C45D', DECLINED: '#C62F36', SKIPPED: '#9F9FA9' };
export function PersonStatus({ person: p }: { person: RecipientDto }) {
  const text = p.status === 'COMPLETED' ? (p.role === 'APPROVER' ? 'Approved' : 'Signed') : p.status === 'DECLINED' ? 'Declined' : p.role === 'CC' ? 'Gets the final copy' : p.status === 'VIEWED' ? 'Opened' : p.status === 'SENT' ? 'Sent' : p.status === 'SKIPPED' ? 'Not needed' : p.inviteAt ? `Goes out ${dateTime(p.inviteAt)}` : 'Not their turn yet';
  return <span key={p.status} className="inline-flex animate-enter items-center gap-1.5 whitespace-nowrap rounded-full border bg-white px-2.5 py-1 text-xs font-medium"><span className="size-1.5 rounded-full" style={{ background: DOT[p.role === 'CC' && p.status !== 'COMPLETED' ? 'WAITING' : p.status] }} />{text}</span>;
}
/** Groups people who can act at the same time. */
export const bySteps = <T extends { step: number }>(people: T[]): T[][] => [...new Set(people.map((p) => p.step))].sort((a, b) => a - b).map((s) => people.filter((p) => p.step === s));
