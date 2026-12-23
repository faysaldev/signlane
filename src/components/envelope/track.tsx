'use client';
import { correctRecipientBody, deviceName, type EnvelopeDetailDto, EVENT_TEXT, LANGUAGES, type RecipientDto, voidBody } from '@/shared';
import { ArrowLeftIcon, ArrowUUpLeftIcon, CalendarPlusIcon, CopyIcon, DeviceMobileIcon, GavelIcon, HandshakeIcon, DotsThreeIcon, DownloadSimpleIcon, FolderSimpleIcon, PaperclipIcon, PaperPlaneTiltIcon, PencilSimpleIcon, ProhibitIcon, StackIcon } from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { OrganiseDialog } from '@/components/app/folders';
import { AiButton } from '@/components/app/ai';
import { HelpButton } from '@/components/app/help';
import { useCan, useFeature } from '@/components/app/parts';
import { ContractDialog } from '@/components/proposal/contracts';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { cardGradient, envelopeStatus, StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { api, downloadFile, errorMessage, json } from '@/lib/api';
import { dateTime, fileSize, pages, shortDate } from '@/lib/format';
import { refreshEnvelopes } from '@/lib/hooks';
import { WAY } from './person-more';
import { Notary } from './notary';
import { bySteps, calledIn, PersonAvatar, PersonStatus, ROLE } from './people';
import { Questions } from './questions';
import { organise, SaveTemplateDialog } from './template';
const PdfThumb = dynamic(() => import('@/components/editor/pdf-thumb'), { ssr: false });

type Ask = { kind: 'device'; person: RecipientDto } | { kind: 'void' } | { kind: 'extend' } | { kind: 'correct'; person: RecipientDto };
export function Track({ env, onChange }: { env: EnvelopeDetailDto; onChange: (e: EnvelopeDetailDto) => void }) {
  const router = useRouter();
  const [ask, setAsk] = useState<Ask | null>(null), [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false), [placing, setPlacing] = useState(false), [storing, setStoring] = useState(false), sells = useFeature('proposals'), manage = useCan('team'), holds = useFeature('enterprise'), send = useCan('send'), mine = env.mine && send;
  const before = useRef(env.status), [fresh, setFresh] = useState(false);
  useEffect(() => { if (env.status === 'COMPLETED' && before.current !== 'COMPLETED') setFresh(true); before.current = env.status; }, [env.status]);
  const shown = envelopeStatus(env.status), open = env.status === 'SENT' && mine, path = `/envelopes/${env.id}`, steps = bySteps(env.recipients);
  const act = async (url: string, done: string, then: (e: EnvelopeDetailDto) => void = onChange) => { setBusy(true); try { then(await api<EnvelopeDetailDto>(url, json())); toast(done); void refreshEnvelopes(); } catch (e) { toast.error(errorMessage(e)); } setBusy(false); };
  const hold = async () => { try { await api(`${path}/hold`, json({ hold: !env.legalHold })); onChange(await api<EnvelopeDetailDto>(path)); toast(env.legalHold ? 'The legal hold is off.' : 'On legal hold. Nobody can delete it.'); } catch (e) { toast.error(errorMessage(e)); } };
  const copy = () => act(`${path}/copy`, 'A new draft is ready. Change what you need and send it.', (e) => router.push(`/envelopes/${e.id}`));
  const get = (id: string, kind: 'original' | 'final') => downloadFile(id, kind).catch((e) => toast.error(errorMessage(e)));
  const waiting = env.recipients.filter((r) => (r.role === 'SIGNER' || r.role === 'APPROVER') && (r.status === 'SENT' || r.status === 'VIEWED'));
  const line = { TEMPLATE: '', DRAFT: `A draft of ${env.owner.name}. Not sent yet`, SCHEDULED: env.undo ? 'Sending now' : `Goes out ${env.sendAt ? dateTime(env.sendAt) : 'soon'}`, SENT: `Waiting for ${waiting.map(calledIn).join(' and ') || 'the next step'}. Expires ${env.expiresAt ? shortDate(env.expiresAt) : ''}`, FINISHING: 'Everyone is done. Making the final PDF', FAILED: env.endReason ?? 'The final PDF could not be made. Nothing is lost.', COMPLETED: `Completed ${env.endedAt ? dateTime(env.endedAt) : ''}`, DECLINED: `Reason: ${env.endReason ?? ''}`, VOIDED: `Reason: ${env.endReason ?? ''}`, EXPIRED: 'Not everyone finished in time' }[env.status];
  return (
    <div className="h-full overflow-y-auto">
      <title>{env.title}</title>
      <div className="relative flex flex-wrap items-center gap-3 overflow-hidden border-b px-3 py-4 sm:px-6" style={{ background: cardGradient(shown.status) }}>
        {fresh && <span aria-hidden className="absolute inset-y-0 left-0 w-1/3 animate-sweep bg-primary/50 blur-md" />}
        <Link href="/envelopes" aria-label="Back to agreements" className="relative rounded-lg p-2 hover:bg-raised"><ArrowLeftIcon size={18} /></Link>
        <div className="relative min-w-0 flex-1 basis-60" aria-live="polite"><div className="flex items-center gap-3"><h1 className="truncate text-lg">{env.title}</h1><StatusPill key={shown.label} {...shown} className="shrink-0 animate-enter bg-panel" />{env.legalHold && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-panel px-2.5 py-1 text-xs font-medium"><GavelIcon />On hold</span>}{env.test && <span className="shrink-0 rounded-full bg-warn-soft px-2.5 py-1 text-xs font-medium text-warn">Test</span>}</div><p className="mt-0.5 text-sm text-menu">{line}</p></div>
        <div className="relative flex gap-2">
          <HelpButton className="shrink-0 rounded-lg p-2.5 hover:bg-raised" />{env.status === 'SCHEDULED' && mine && !env.undo && <Button variant="outline" disabled={busy} onClick={() => act(`${path}/unschedule`, 'Back to draft. Nothing was sent.')}>Edit instead</Button>}
          {env.status === 'FAILED' && mine && <Button disabled={busy} onClick={() => act(`${path}/retry`, 'Trying again.')}>Try again</Button>}
          {send && ['DECLINED', 'VOIDED', 'EXPIRED'].includes(env.status) && <Button disabled={busy} onClick={copy}><CopyIcon />Copy to a new draft</Button>}
          {env.status === 'COMPLETED' && env.documents.length === 1 && <Button onClick={() => get(env.documents[0]!.id, 'final')}><DownloadSimpleIcon />Download signed PDF</Button>}
          {send && <DropdownMenu><DropdownMenuTrigger aria-label="More actions" className="rounded-lg border bg-panel p-2.5 hover:bg-segment"><DotsThreeIcon size={18} weight="bold" /></DropdownMenuTrigger>
            <DropdownMenuContent align="end"><DropdownMenuItem onSelect={copy}><CopyIcon />Copy to a new draft</DropdownMenuItem><DropdownMenuItem onSelect={() => setSaving(true)}><StackIcon />Save as a template</DropdownMenuItem>{mine && sells && env.status === 'COMPLETED' && <DropdownMenuItem onSelect={() => setStoring(true)}><HandshakeIcon />Add to contracts</DropdownMenuItem>}{manage && (holds || env.legalHold) && <DropdownMenuItem onSelect={() => void hold()}><GavelIcon />{env.legalHold ? 'End the legal hold' : 'Put on legal hold'}</DropdownMenuItem>}{mine && <DropdownMenuItem onSelect={() => setPlacing(true)}><FolderSimpleIcon />Folder and tags</DropdownMenuItem>}{open && <><DropdownMenuItem onSelect={() => setAsk({ kind: 'extend' })}><CalendarPlusIcon />Change dates</DropdownMenuItem><DropdownMenuItem variant="destructive" onSelect={() => setAsk({ kind: 'void' })}><ProhibitIcon />Cancel envelope</DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu>}
        </div>
      </div>
      {env.undo && mine && <Sending busy={busy} until={env.sendAt!} undo={() => act(`${path}/unschedule`, 'Taken back. Nothing was sent.')} />}
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-8 sm:px-8 xl:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-10">
          {env.sentAt && <Questions env={env} canAnswer={open} />}
          <section className="space-y-4"><h2 className="text-2xl">People</h2>
            <ol className="space-y-3">{steps.map((group, i) => (
              <li key={group[0]!.id} style={{ '--i': i } as React.CSSProperties} className="stagger animate-enter rounded-card border bg-tile p-4">{steps.length > 1 && <p className="mb-3 text-sm text-muted-foreground">Step {i + 1}</p>}
                <ul className="space-y-4">{group.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2"><PersonAvatar name={calledIn(r)} position={r.position} done={r.status === 'COMPLETED'} />
                    <div className="min-w-0 flex-1 basis-40"><p className="truncate text-sm font-medium">{calledIn(r)}</p><p className="truncate text-xs text-muted-foreground">{[r.groupName && (r.name === r.groupName ? 'Group' : r.groupName), r.email, r.inPerson && 'In person', r.delivery !== 'EMAIL' && `${WAY[r.delivery]} to ${r.phone}`, r.language !== 'en' && LANGUAGES[r.language], r.witnessForId ? (r.name ? r.roleName : 'Named by the signer') : ROLE[r.role].label].filter(Boolean).join(' · ')}</p></div>
                    {open && r.inPerson && (r.status === 'SENT' || r.status === 'VIEWED') && <Button size="sm" onClick={() => setAsk({ kind: 'device', person: r })}><DeviceMobileIcon />Sign on this device</Button>}
                    <PersonStatus person={r} />
                    {open && r.status !== 'COMPLETED' && r.status !== 'SKIPPED' && !r.groupId && (!r.witnessForId || r.email) && <DropdownMenu><DropdownMenuTrigger aria-label={`Actions for ${r.name}`} className="rounded-lg p-2 hover:bg-well"><DotsThreeIcon size={18} weight="bold" /></DropdownMenuTrigger><DropdownMenuContent align="end">{r.role !== 'CC' && r.status !== 'WAITING' && !r.inPerson && <DropdownMenuItem onSelect={() => act(`${path}/recipients/${r.id}/resend`, `Sent to ${r.email} again.`)}><PaperPlaneTiltIcon />Send again</DropdownMenuItem>}<DropdownMenuItem onSelect={() => setAsk({ kind: 'correct', person: r })}><PencilSimpleIcon />Correct name or email</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
                  </li>))}</ul></li>
            ))}</ol>
          </section>
          <section className="space-y-4"><h2 className="text-2xl">Documents</h2>
            <ul className="grid gap-4 sm:grid-cols-2">{env.documents.map((x) => { const final = env.status === 'COMPLETED'; return (
              <li key={x.id} className="flex items-center gap-4 rounded-card border bg-card-soft p-3"><div aria-hidden className="h-24 w-20 shrink-0 overflow-hidden rounded-lg paper bg-white shadow-soft"><PdfThumb id={x.id} kind={final ? 'final' : 'original'} width={80} /></div>
                <div className="min-w-0 space-y-2"><p className="truncate text-sm font-medium">{final ? <Link href={`/documents/${x.id}`} className="rounded hover:underline">{x.name}</Link> : x.name}</p><p className="text-xs text-muted-foreground">{pages(x.pageCount)}</p><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" aria-label={`Download ${x.name}, ${final ? 'Signed PDF' : 'Original'}`} onClick={() => get(x.id, final ? 'final' : 'original')}><DownloadSimpleIcon />{final ? 'Signed PDF' : 'Original'}</Button><AiButton documentId={x.id} name={x.name} kinds={['summary', 'ask', 'contract', 'risks', 'review']} envelopeId={env.id} /></div></div></li>); })}</ul>
            {env.files.length > 0 && <><h3 className="text-lg">Files from signers</h3><ul className="space-y-2">{env.files.map((x) => <li key={x.id} className="flex items-center gap-3 rounded-2xl border bg-card-soft p-3 pl-4"><PaperclipIcon size={18} className="shrink-0" /><p className="min-w-0 flex-1 text-sm"><span className="block truncate font-medium">{x.name}</span><span className="text-xs text-muted-foreground">{x.person} · {fileSize(x.sizeBytes)}</span></p><Button size="sm" variant="outline" aria-label={`Download ${x.name}`} onClick={async () => { try { window.location.assign((await api<{ url: string }>(`${path}/files/${x.id}`)).url); } catch (e) { toast.error(errorMessage(e)); } }}><DownloadSimpleIcon />Download</Button></li>)}</ul></>}
            {env.message && <blockquote className="rounded-card bg-tile p-5 text-sm whitespace-pre-line"><p className="mb-1 text-muted-foreground">Your message</p>{env.message}</blockquote>}
          </section>
          <Notary env={env} onChange={onChange} />
        </div>
        <section className="space-y-4"><h2 className="text-2xl">Activity</h2>
          {env.events.length ? <ol className="relative space-y-5 pl-5 before:absolute before:bottom-2 before:left-[3px] before:top-2 before:w-px before:bg-border">{[...env.events].reverse().map((e) => (
            <li key={e.seq} className="relative animate-enter text-sm"><span aria-hidden className="absolute -left-5 top-1.5 size-[7px] rounded-full ring-4 ring-panel" style={{ background: ['SIGNED', 'APPROVED', 'COMPLETED'].includes(e.type) ? '#20C45D' : ['DECLINED', 'VOIDED', 'EXPIRED'].includes(e.type) ? '#C62F36' : '#9F9FA9' }} />
              <p className="font-medium">{EVENT_TEXT[e.type] ?? e.type}</p>{e.detail && (e.type === 'COMPLETED' ? <p className="break-all text-xs text-muted-foreground">File fingerprint: {e.detail}</p> : <p className="break-words text-menu">{e.detail}</p>)}<p className="break-words text-xs text-muted-foreground">{e.actor}</p><p className="text-xs text-muted-foreground">{[dateTime(e.createdAt), deviceName(e.userAgent), e.ip].filter(Boolean).join(' · ')}</p></li>
          ))}</ol> : <p className="text-sm text-muted-foreground">Every step is recorded here once the envelope is sent.</p>}
        </section>
      </div>
      <Dialog open={!!ask} onOpenChange={(o) => !o && setAsk(null)}><DialogContent aria-describedby={undefined}>
        {ask?.kind === 'device' && <><DialogTitle>Hand your device to {ask.person.name}?</DialogTitle><DialogDescription>We log you out first, so they only see this envelope. Log in again when you get your device back.</DialogDescription><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setAsk(null)}>Not now</Button><Button disabled={busy} onClick={async () => { setBusy(true); try { await api(`${path}/recipients/${ask.person.id}/in-person`, json()); window.location.assign(`/sign/${ask.person.id}`); } catch (e) { toast.error(errorMessage(e)); setBusy(false); } }}>Start signing</Button></div></>}
        {ask?.kind === 'void' && <VoidForm path={path} done={(e) => { setAsk(null); onChange(e); }} />}
        {ask?.kind === 'extend' && <ExtendForm env={env} done={(e) => { setAsk(null); onChange(e); }} />}
        {ask?.kind === 'correct' && <CorrectForm path={path} person={ask.person} done={(e) => { setAsk(null); onChange(e); }} />}
      </DialogContent></Dialog>
      <ContractDialog at={storing ? { title: env.title, party: env.recipients[0] ? calledIn(env.recipients[0]) : '', envelopeId: env.id } : null} close={() => setStoring(false)} done={() => toast('Added to your contracts.')} />
      <SaveTemplateDialog env={saving ? env : null} onClose={() => setSaving(false)} />
      <OrganiseDialog kind="DOCUMENT" item={placing ? { name: env.title, folderId: env.folderId, tags: env.tags } : null} onClose={() => setPlacing(false)} save={async (v) => { await organise(env.id)(v); onChange({ ...env, ...v }); }} />
    </div>
  );
}
/** The last chance to take it back. The server sends it when the time is up, also when this page is closed. */
function Sending({ until, undo, busy }: { until: string; undo: () => void; busy: boolean }) {
  const [left, setLeft] = useState(() => Date.parse(until) - Date.now());
  useEffect(() => { const t = setInterval(() => setLeft(Date.parse(until) - Date.now()), 250); return () => clearInterval(t); }, [until]);
  return <div role="status" className="flex animate-enter items-center justify-center gap-4 border-b bg-good-soft px-4 py-2.5 text-sm"><span>Sending your envelope</span>{left > 400 && <Button size="sm" variant="outline" autoFocus disabled={busy} onClick={undo}><ArrowUUpLeftIcon />Undo<span aria-hidden className="tabular-nums text-muted-foreground">{Math.ceil(left / 1000)}</span></Button>}</div>;
}
type Done = (e: EnvelopeDetailDto) => void;
function VoidForm({ path, done }: { path: string; done: Done }) {
  const f = useZodForm(voidBody, async (body) => done(await api(`${path}/void`, json(body))));
  return <><DialogTitle>Cancel this envelope?</DialogTitle><DialogDescription>Nobody can open or sign it any more. We email the people who already received it, with your reason.</DialogDescription><form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Reason" name="reason" autoFocus maxLength={500} error={f.errors.reason} /><SubmitButton busy={f.busy}>Cancel envelope</SubmitButton></form></>;
}
function CorrectForm({ path, person, done }: { path: string; person: RecipientDto; done: Done }) {
  const f = useZodForm(correctRecipientBody, async (body) => done(await api(`${path}/recipients/${person.id}`, json(body, 'PATCH'))));
  return <><DialogTitle>Correct {person.name}</DialogTitle><DialogDescription>The old link stops working. {person.status === 'WAITING' ? 'We email the new address when it is their turn.' : 'We email a new one straight away.'}</DialogDescription><form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Name" name="name" defaultValue={person.name} error={f.errors.name} /><FormField label="Email" name="email" type="email" defaultValue={person.email} error={f.errors.email} /><SubmitButton busy={f.busy}>Save</SubmitButton></form></>;
}
function ExtendForm({ env, done }: { env: EnvelopeDetailDto; done: Done }) {
  const [days, setDays] = useState(30), [remind, setRemind] = useState(env.reminderDays ?? 0), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  return <><DialogTitle>Change dates</DialogTitle><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { done(await api(`/envelopes/${env.id}/extend`, json({ expiryDays: days, reminderDays: remind || null }))); } catch (x) { setProblem(errorMessage(x)); setBusy(false); } }}><FormProblem>{problem}</FormProblem><FormField label="Expires in (days from today)" type="number" min={1} max={365} required value={days || ''} onChange={(e) => setDays(Number(e.target.value))} /><div className="space-y-2"><Label htmlFor="ext-remind">Reminders</Label><select id="ext-remind" value={remind} onChange={(e) => setRemind(Number(e.target.value))} className="h-11 w-full rounded-lg border border-input bg-panel px-2.5 text-sm"><option value={0}>None</option>{[1, 2, 3, 5, 7, 14, 30].map((n) => <option key={n} value={n}>{n === 1 ? 'Every day' : `Every ${n} days`}</option>)}</select></div><SubmitButton busy={busy}>Save</SubmitButton></form></>;
}
