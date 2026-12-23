'use client';
import { HelpButton } from '@/components/app/help';
import { type AnalyticsDto, type ApprovalDto, type Block, decideBody, endBody, type ProposalDetailDto } from '@/shared';
import { ArrowLeftIcon, ChatCircleIcon, CheckCircleIcon, CopyIcon, DotsThreeIcon, DownloadSimpleIcon, PaperPlaneTiltIcon, PencilSimpleIcon, ProhibitIcon, StackIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { box, Confirm, nth, Tabs, useCan } from '@/components/app/parts';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { cardGradient, proposalStatus, StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, errorMessage, json } from '@/lib/api';
import { dateTime, plural, shortDate, timeAgo } from '@/lib/format';
import { refreshProposals } from '@/lib/hooks';
import { Comments, type Target, useComments } from './comments';
import { History, Versions } from './history';
import { Now } from './live';
import { Invoice, Payments } from './payments';
import { openPdf } from './pdf';
import { ProposalView } from './view';

export const spent = (s: number) => (s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min${s % 60 && s < 600 ? ` ${s % 60} s` : ''}` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`);
type Side = 'activity' | 'comments' | 'versions';
export function ProposalTrack({ p, comments, onChange }: { p: ProposalDetailDto; comments: boolean; onChange: (p: ProposalDetailDto) => void }) {
  const router = useRouter(), send = useCan('send'), mine = p.mine && send, shown = proposalStatus(p.status), before = useRef(p.status), [fresh, setFresh] = useState(false);
  const [side, setSide] = useState<Side>(comments ? 'comments' : 'activity'), [target, setTarget] = useState<Target>(null), [busy, setBusy] = useState(false), [asking, setAsking] = useState<'revise' | 'withdraw' | null>(null), aside = useRef<HTMLElement>(null);
  const count = useComments(p.id).data?.items.filter((x) => !x.parentId && x.state === 'OPEN').length ?? 0;
  useEffect(() => { if (p.status === 'ACCEPTED' && before.current !== 'ACCEPTED') setFresh(true); before.current = p.status; }, [p.status]);
  const act = async (path: string, done: string, body: object = {}) => { setBusy(true); try { onChange(await api(`/proposals/${p.id}${path}`, json(body))); toast(done); void refreshProposals(); } catch (e) { toast.error(errorMessage(e)); } setBusy(false); };
  const copy = async (template: boolean) => { try { const x = await api<ProposalDetailDto>('/proposals', json({ from: p.id, template })); void refreshProposals(); router.push(`/proposals/${x.id}`); } catch (e) { toast.error(errorMessage(e)); } };
  const now = p.approvals.filter((a) => a.status === 'PENDING'), line = { DRAFT: `A draft of ${p.owner.name}`, TEMPLATE: `A template of ${p.owner.name}`, IN_REVIEW: `Waiting for ${now.map((a) => a.approver.name).join(' and ')}`, APPROVED: 'Approved. It can go to the client now', SENT: `${p.viewedAt ? `First opened ${timeAgo(p.viewedAt)}` : 'Not opened yet'}. Open until ${p.expiresAt ? shortDate(p.expiresAt) : ''}`, ACCEPTED: `Accepted by ${p.acceptance?.name}, ${p.endedAt ? dateTime(p.endedAt) : ''}`, DECLINED: p.endReason ? `Reason: ${p.endReason}` : 'No reason was given', EXPIRED: `Ended ${p.endedAt ? shortDate(p.endedAt) : ''}`, WITHDRAWN: `Withdrawn ${p.endedAt ? shortDate(p.endedAt) : ''}` }[p.status];
  // An accepted proposal shows what was agreed. Before that it shows everything the client can choose from.
  const agreed = useMemo(() => p.acceptance ? Object.fromEntries(p.acceptance.totals.lines.map((l) => [l.id, { on: l.on, quantity: l.quantity }])) : undefined, [p.acceptance]);
  const mayRevise = mine && ['IN_REVIEW', 'APPROVED', 'SENT', 'DECLINED', 'EXPIRED', 'WITHDRAWN'].includes(p.status);
  const about = (b: Block, suggest: boolean) => { setTarget({ blockId: b.id, suggest }); setSide('comments'); requestAnimationFrame(() => { if (aside.current && aside.current.getBoundingClientRect().top > window.innerHeight * 0.7) aside.current.scrollIntoView(); }); };
  return (
    <div className="h-full overflow-y-auto"><title>{p.title}</title>
      <div className="relative flex flex-wrap items-center gap-3 overflow-hidden border-b px-3 py-4 sm:px-6" style={{ background: cardGradient(shown.status) }}>
        {fresh && <span aria-hidden className="absolute inset-y-0 left-0 w-1/3 animate-sweep bg-primary/50 blur-md" />}
        <Link href="/proposals" aria-label="Back to proposals" className="relative rounded-lg p-2 hover:bg-raised"><ArrowLeftIcon size={18} /></Link>
        <div className="relative min-w-0 flex-1 basis-60" aria-live="polite"><div className="flex items-center gap-3"><h1 className="truncate text-lg">{p.title}</h1><StatusPill key={shown.label} {...shown} className="shrink-0 animate-enter bg-panel" />{p.viewingNow && <Now />}</div><p className="mt-0.5 text-sm text-menu">{line}</p></div>
        <div className="relative flex gap-2"><HelpButton className="shrink-0 rounded-lg p-2 hover:bg-segment" />
          {mine && p.status === 'APPROVED' && <Button disabled={busy} onClick={() => void act('/send', `Sent to ${p.client.name}.`, { revision: p.revision })}><PaperPlaneTiltIcon />Send now</Button>}
          {mayRevise && <Button variant="outline" disabled={busy} onClick={() => (p.status === 'SENT' || p.status === 'APPROVED' ? setAsking('revise') : void act('/revise', 'Back to draft.'))}><PencilSimpleIcon />Change it</Button>}
          {p.acceptance?.pdf === 'READY' && <Button onClick={() => void openPdf(`/proposals/${p.id}/pdf`)}><DownloadSimpleIcon />Signed PDF</Button>}
          {p.acceptance?.pdf === 'FAILED' && mine && <Button disabled={busy} onClick={() => void act('/pdf/retry', 'Trying again.')}>Make the PDF again</Button>}
          {send && <DropdownMenu><DropdownMenuTrigger aria-label="More actions" className="rounded-lg border bg-panel p-2.5 hover:bg-segment"><DotsThreeIcon size={18} weight="bold" /></DropdownMenuTrigger><DropdownMenuContent align="end">{!p.acceptance && <DropdownMenuItem onSelect={() => void openPdf(`/proposals/${p.id}/pdf`)}><DownloadSimpleIcon />Download as PDF</DropdownMenuItem>}<DropdownMenuItem onSelect={() => void copy(false)}><CopyIcon />Duplicate</DropdownMenuItem><DropdownMenuItem onSelect={() => void copy(true)}><StackIcon />Save as a template</DropdownMenuItem>{mine && p.status === 'SENT' && <DropdownMenuItem variant="destructive" onSelect={() => setAsking('withdraw')}><ProhibitIcon />Withdraw</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu>}
        </div>
      </div>
      <div className="mx-auto grid max-w-7xl gap-8 px-3 py-6 sm:px-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 rounded-card bg-frame p-2 sm:p-5"><ProposalView content={p.content} variables={p.variables} assets={p.assets} selection={agreed} className="mx-auto max-w-3xl" wrap={(b, inner) => (!send || b.type === 'pagebreak' ? inner : <div className="group/block relative">{inner}<div className="absolute -top-3 right-0 flex gap-1 opacity-0 transition-opacity duration-200 focus-within:opacity-100 group-hover/block:opacity-100" style={{ fontFamily: 'var(--font-jakarta)' }}><Button size="xs" variant="outline" onClick={() => about(b, false)}><ChatCircleIcon />Comment</Button>{b.type === 'text' && p.status !== 'ACCEPTED' && <Button size="xs" variant="outline" onClick={() => about(b, true)}><PencilSimpleIcon />Suggest</Button>}</div></div>)} /></div>
        <aside ref={aside} aria-label="Details" className="min-w-0 space-y-6">
          {p.approvals.length > 0 && !['SENT', 'ACCEPTED'].includes(p.status) && <Part title="Approval"><Approval p={p} onChange={onChange} /></Part>}
          <Tabs<Side> label="Details" value={side} onChange={setSide} items={[{ key: 'activity', label: 'Activity' }, { key: 'comments', label: 'Comments', count: count || undefined }, { key: 'versions', label: 'Versions' }]} />
          {side === 'activity' && <>{p.payments.length > 0 && <Part title="Payments"><Payments p={p} onChange={onChange} /></Part>}{(p.invoice || (mine && p.canInvoice.length > 0)) && <Part title="Invoice"><Invoice p={p} may={mine} onChange={onChange} /></Part>}{(p.sentAt || p.viewedAt) && <Reading p={p} />}{p.guests.length > 0 && <Part title="People"><ul className="space-y-3">{p.guests.map((g) => <li key={g.id} className="flex items-center justify-between gap-3 text-sm"><div className="min-w-0"><p className="truncate font-medium">{g.name}</p><p className="truncate text-xs text-muted-foreground">{g.email}{g.role === 'VIEWER' && `, shared by ${g.invitedBy}`}</p></div>{mine && (p.status === 'SENT' || p.status === 'ACCEPTED') && <Button size="sm" variant="outline" aria-label={`Send again, a new link for ${g.name}`} onClick={async () => { try { await api(`/proposals/${p.id}/guests/${g.id}/resend`, json()); toast(`We emailed ${g.name} a new link.`); } catch (e) { toast.error(errorMessage(e)); } }}>Send again</Button>}</li>)}</ul></Part>}<Part title="History"><History events={p.events} /></Part></>}
          {side === 'comments' && <Comments p={p} blocks={p.content.blocks} variables={p.variables} target={target} setTarget={setTarget} before={async () => p.revision} onApplied={async () => onChange(await api(`/proposals/${p.id}`))} />}
          {side === 'versions' && <Versions p={p} />}
        </aside>
      </div>
      <Confirm open={asking === 'revise'} onClose={() => setAsking(null)} danger={false} title="Take it back to change it?" text={p.status === 'SENT' ? 'Your client keeps the link, and sees that you are working on a new version. The version you sent stays in the history.' : 'A changed proposal may need approval again.'} yes="Change it" no="Leave it" act={async () => { onChange(await api(`/proposals/${p.id}/revise`, json())); void refreshProposals(); }} />
      <Dialog open={asking === 'withdraw'} onOpenChange={(o) => !o && setAsking(null)}><DialogContent><DialogTitle>Withdraw this proposal?</DialogTitle><DialogDescription>Your client can no longer read or accept it. You can still change it and send it again.</DialogDescription><Withdraw id={p.id} done={(x) => { setAsking(null); onChange(x); void refreshProposals(); }} /></DialogContent></Dialog>
    </div>
  );
}
const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className={cn(box, 'animate-enter p-5')}><h2 className="text-lg">{title}</h2>{children}</section>;
function Withdraw({ id, done }: { id: string; done: (p: ProposalDetailDto) => void }) { const f = useZodForm(endBody, async (body) => done(await api(`/proposals/${id}/withdraw`, json(body)))); return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Reason, for your team only (optional)" name="reason" maxLength={500} error={f.errors.reason} /><SubmitButton busy={f.busy}>Withdraw proposal</SubmitButton></form>; }

const STEP: Record<ApprovalDto['status'], [string, string]> = { WAITING: ['Comes next', '#9F9FA9'], PENDING: ['Waiting', '#895BF4'], APPROVED: ['Approved', '#20C45D'], REJECTED: ['Sent back', '#C62F36'], CANCELLED: ['Cancelled', '#6B6B66'] };
function Approval({ p, onChange }: { p: ProposalDetailDto; onChange: (p: ProposalDetailDto) => void }) {
  return <ol className="space-y-4">{p.approvals.map((a, i) => <li key={a.id} style={nth(i)} className="stagger animate-enter space-y-3 text-sm"><div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="truncate font-medium">{a.approver.name}</p><p className="truncate text-xs text-muted-foreground">{a.rule}{a.decidedAt && `, ${dateTime(a.decidedAt)}`}</p></div><span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-panel px-2.5 py-1 text-xs font-medium"><span aria-hidden className="size-1.5 rounded-full" style={{ background: STEP[a.status][1] }} />{STEP[a.status][0]}</span></div>{a.note && <p className="rounded-xl bg-panel p-3">{a.note}</p>}{a.canDecide && <Decide path={`/proposals/${p.id}/approvals/${a.id}`} done={(x, ok) => { onChange(x); toast(ok ? 'Approved.' : `Sent back to ${p.owner.name}.`); void refreshProposals(); }} />}</li>)}</ol>;
}
function Decide({ path, done }: { path: string; done: (p: ProposalDetailDto, ok: boolean) => void }) {
  const [busy, setBusy] = useState(false), [note, setNote] = useState(''), [error, setError] = useState('');
  const go = async (approve: boolean) => { const b = decideBody.safeParse({ approve, note }); if (!b.success) return setError(b.error.issues[0]!.message); setError(''); setBusy(true); try { done(await api(path, json(b.data)), approve); } catch (e) { setError(errorMessage(e)); setBusy(false); } };
  return <div className="space-y-3 rounded-2xl bg-raised p-4 shadow-soft"><p className="font-medium">Your decision</p><FormField label="Note" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} hint="Needed when you send it back" error={error} /><div className="flex gap-2"><Button className="flex-1" disabled={busy} onClick={() => void go(true)}><CheckCircleIcon />Approve</Button><Button className="flex-1" variant="outline" disabled={busy} onClick={() => void go(false)}>Send back</Button></div></div>;
}
function Reading({ p }: { p: ProposalDetailDto }) {
  const { data: a } = useSWR<AnalyticsDto>(`/proposals/${p.id}/analytics`, api, { refreshInterval: p.status === 'SENT' ? 10_000 : 0 }), most = Math.max(1, ...(a?.pages.map((x) => x.seconds) ?? []));
  if (!a) return null;
  if (!a.opens) return <Part title="Reading"><p className="text-sm text-muted-foreground">Nobody opened it yet. We tell you as soon as someone does.</p></Part>;
  return <Part title="Reading">
    <dl className="grid grid-cols-3 gap-2 text-sm">{([['Opened', plural(a.opens, 'time')], ['Readers', a.people], ['Time', spent(a.seconds)]] as const).map(([k, v]) => <div key={k} className="rounded-xl bg-panel p-3"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>
    {a.forwarded && <p className="flex gap-2 rounded-xl bg-tile p-3 text-sm"><WarningCircleIcon size={18} className="mt-0.5 shrink-0" />A link was opened on a second device. It may have been forwarded.</p>}
    <div className="space-y-3"><h3 className="text-sm">Time per page</h3><ul className="space-y-3">{a.pages.map((x, i) => <li key={i} className="space-y-1 text-sm"><div className="flex justify-between gap-3"><span className="truncate">{x.title}</span><span className="shrink-0 tabular-nums">{spent(x.seconds)}</span></div><div aria-hidden className="h-2 overflow-hidden rounded-full bg-well"><div className="h-full origin-left rounded-full bg-[#4F8FD0] transition-transform duration-500 ease-enter" style={{ transform: `scaleX(${x.seconds / most})` }} /></div></li>)}</ul></div>
    <details><summary className="w-fit cursor-pointer rounded text-sm font-medium">All visits</summary><ul className="mt-3 max-h-72 space-y-3 overflow-y-auto text-sm" tabIndex={0} aria-label="All visits">{a.visits.map((v) => <li key={v.id}><p className="flex flex-wrap items-center gap-2"><span className="font-medium">{v.name}</span>{v.now && <Now />}{v.newDevice && <span className="rounded-full border bg-panel px-2 py-0.5 text-xs">Other device</span>}</p><p className="text-xs text-muted-foreground">{[dateTime(v.startedAt), spent(v.seconds), v.device, `version ${v.version}`].filter(Boolean).join(' · ')}</p></li>)}</ul></details>
  </Part>;
}
