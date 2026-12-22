'use client';
import { type ClientViewDto, CONSENT_TEXT, CONSENT_VERSION, defaultSelection, describeTerms, endBody, guestCommentBody, money, planPayments, type Selection, selectionProblem, shareBody, sumRows, tablesOf, totals } from '@/shared';
import { ChatCircleIcon, CheckCircleIcon, DownloadSimpleIcon, DotsThreeIcon, PencilLineIcon, ShareNetworkIcon, XCircleIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import Link from 'next/link';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { Avatar } from '@/components/app/shell';
import { Folder, SignaturePaper } from '@/components/art/folder';
import { BrandLogo, useBrandColor } from '@/components/brand';
import { SignatureDialogFor } from '@/components/editor/signature-dialog';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Card } from '@/components/sign/sign-screen';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, ApiError, errorMessage, json } from '@/lib/api';
import { dateTime, shortDate, timeAgo } from '@/lib/format';
import { openGuest } from '@/lib/guest';
import { payLine, PayPill } from './payments';
import { openPdf } from './pdf';
import { ProposalView } from './view';

const REFRESH = { OPEN: 20_000, UPDATING: 15_000, ACCEPTED: 0, CLOSED: 0 };
export function ClientScreen({ id }: { id: string }) {
  const { data: v, error, mutate } = useSWR(['p', id], () => openGuest<ClientViewDto>(`/p/${id}`), { revalidateOnReconnect: false, shouldRetryOnError: false, refreshInterval: (x) => (x?.acceptance?.pdf === 'PROCESSING' ? 3000 : x ? REFRESH[x.state] : 0) });
  const put = useCallback((x: ClientViewDto) => { void mutate(x, { revalidate: false }); }, [mutate]);
  useEffect(() => { const again = () => { if (window.location.hash.startsWith('#token=')) void mutate(); }; window.addEventListener('hashchange', again); return () => window.removeEventListener('hashchange', again); }, [mutate]);
  // Back from the payment page: ask once, because the page can be faster than the news from the bank.
  const ready = !!v; useEffect(() => { const paid = new URLSearchParams(window.location.search).get('paid'); if (!ready || !paid) return; window.history.replaceState(window.history.state, '', window.location.pathname); api<ClientViewDto>(`/p/${id}/pay/check`, json({ paymentId: paid })).then(put, () => {}); }, [ready, id, put]);
  useBrandColor(v?.brand);
  if (error && (!v || (error instanceof ApiError && [401, 410].includes(error.status)))) { const gone = error instanceof ApiError && [400, 401, 410].includes(error.status); return <Card art={<Folder tone="blue" />} title={!gone ? 'We could not open this' : (error as ApiError).status === 401 ? 'Open this from your email' : 'This link no longer works'}><p>{gone && (error as ApiError).status === 401 ? 'Use the button in the email you received.' : gone && (error as ApiError).status === 400 ? 'Check that you opened the whole link from the email.' : errorMessage(error)}</p>{gone ? <p>Ask the sender to send it again if you still need it.</p> : <Button onClick={() => void mutate()}>Try again</Button>}</Card>; }
  if (!v) return <main id="main" className="h-dvh animate-pulse bg-tile" aria-label="Loading" />;
  if (v.state === 'UPDATING') return <Card brand={v.brand} art={<Folder tone="orange" />} title="A new version is on its way"><p>{v.sender} is changing this proposal. You get an email when the new version is ready. This page also updates by itself.</p></Card>;
  if (v.state === 'CLOSED') return <Card brand={v.brand} art={<Folder tone="blue" />} title={v.reason === 'DECLINED' ? 'This proposal was declined' : v.reason === 'EXPIRED' ? 'This proposal has expired' : 'This proposal was withdrawn'}><p>{v.reason === 'EXPIRED' ? `The last day to accept has passed. Reply to the email from ${v.sender} to ask for a new one.` : `If that was a mistake, reply to the email from ${v.sender}.`}</p></Card>;
  return <Reader key={v.version} id={id} v={v} put={put} />;
}
/** Counts reading time while the page is really being looked at. */
function useVisit(id: string, on: boolean) {
  const section = useRef(0);
  useEffect(() => {
    if (!on) return;
    let visit: string | null = null, stop = false;
    const begin = () => api<{ visitId: string | null }>(`/p/${id}/visits`, json()).then((r) => { visit = r.visitId; }, () => {});
    const ping = () => { if (!stop && visit && document.visibilityState === 'visible') void api(`/p/${id}/visits/ping`, json({ visitId: visit, section: section.current })).catch(() => {}); };
    void begin(); const t = setInterval(ping, 10_000), show = () => { if (document.visibilityState === 'visible') void begin(); };
    document.addEventListener('visibilitychange', show);
    return () => { stop = true; clearInterval(t); document.removeEventListener('visibilitychange', show); };
  }, [id, on]);
  return useCallback((n: number) => { section.current = n; }, []);
}
type Ask = 'accept' | 'decline' | 'share' | 'comments' | null;
function Reader({ id, v, put }: { id: string; v: ClientViewDto; put: (v: ClientViewDto) => void }) {
  const c = v.content!, tables = useMemo(() => tablesOf(c), [c]), client = v.me.role === 'CLIENT', accepted = v.state === 'ACCEPTED', open = v.state === 'OPEN' && client;
  const [picked, setPicked] = useState<Selection>(() => defaultSelection(tables)), [ask, setAsk] = useState<Ask>(null), onSection = useVisit(id, v.state === 'OPEN'), signed = v.acceptance;
  // After accepting, the page shows exactly what was agreed.
  const agreed = useMemo(() => signed && Object.fromEntries(signed.totals.lines.map((l) => [l.id, { on: l.on, quantity: l.quantity }])), [signed]), selection = agreed ?? picked, t = totals(tables, selection), strong = sumRows(t, c.currency).filter((r) => r.strong), problem = selectionProblem(tables, selection), priced = tables.some((x) => x.items.length > 0);
  return (
    <div className="flex min-h-dvh flex-col bg-frame"><title>{v.title}</title>
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-white/95 px-3 py-3 backdrop-blur sm:px-6"><BrandLogo brand={v.brand} small /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{v.title}</p><p className="truncate text-xs text-muted-foreground">From {v.sender}{v.expiresAt && !accepted && `, open until ${shortDate(v.expiresAt)}`}</p></div>
        <Button variant="outline" aria-label={`Comments, ${v.comments.length}`} onClick={() => setAsk('comments')}><ChatCircleIcon /><span className="max-sm:hidden">Comments</span>{v.comments.length > 0 && <span className="text-menu">{v.comments.length}</span>}</Button>
        <DropdownMenu><DropdownMenuTrigger aria-label="More actions" className="rounded-lg border bg-white p-2.5 hover:bg-segment"><DotsThreeIcon size={18} weight="bold" /></DropdownMenuTrigger><DropdownMenuContent align="end">{(!accepted || signed?.pdf === 'READY') && <DropdownMenuItem onSelect={() => void openPdf(`/p/${id}/pdf`)}><DownloadSimpleIcon />Download PDF</DropdownMenuItem>}{!accepted && <DropdownMenuItem onSelect={() => setAsk('share')}><ShareNetworkIcon />Share with someone</DropdownMenuItem>}{open && <DropdownMenuItem variant="destructive" onSelect={() => setAsk('decline')}><XCircleIcon />Decline</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu></header>
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 space-y-4 px-3 py-6 sm:py-10">
        {accepted && <Done id={id} v={v} put={put} />}
        <ProposalView content={c} variables={v.variables} assets={v.assets} selection={open || agreed ? selection : undefined} onSelect={open ? setPicked : undefined} onSection={onSection} />
        {!accepted && c.payment.kind !== 'NONE' && client && <Plan title="How you pay"><p>{describeTerms(c.payment)}</p>{planPayments(t, c.payment, new Date()).map((x) => <Line key={x.label} a={x.label} b={`${money(x.amount, c.currency)}${x.interval ? ` per ${x.interval}` : ''}`} />)}</Plan>}
      </main>
      {open ? <div className="sticky bottom-0 z-20 border-t bg-white/95 px-3 py-3 backdrop-blur sm:px-6"><div className="mx-auto flex max-w-3xl items-center justify-between gap-4"><div className="min-w-0" aria-live="polite">{problem ? <p className="text-sm text-destructive">{problem}</p> : priced ? strong.map((r, i) => <p key={r.label} className={i ? 'text-xs text-menu' : 'text-sm'}><span className="text-muted-foreground">{r.label} </span><span key={r.value} className={cn('inline-block animate-enter font-medium tabular-nums', !i && 'text-lg')}>{r.value}</span></p>) : <p className="text-sm">Ready when you are</p>}</div><Button size="lg" disabled={!!problem} onClick={() => setAsk('accept')}><PencilLineIcon />Accept and sign</Button></div></div>
        : !accepted && <p className="border-t bg-white px-4 py-4 text-center text-sm text-muted-foreground">This was shared with you to read. The client it was sent to can accept it.</p>}
      <Accept open={ask === 'accept'} close={() => setAsk(null)} id={id} v={v} selection={picked} put={put} />
      <Dialog open={ask === 'decline'} onOpenChange={(o) => !o && setAsk(null)}><DialogContent><DialogTitle>Decline this proposal?</DialogTitle><DialogDescription>{v.sender} is told, and sees your reason if you write one. This closes the proposal.</DialogDescription><Decline id={id} put={put} /></DialogContent></Dialog>
      <Dialog open={ask === 'share'} onOpenChange={(o) => !o && setAsk(null)}><DialogContent><DialogTitle>Share with someone</DialogTitle><DialogDescription>They get their own link by email and can read and comment. {v.sender} sees who it was shared with.</DialogDescription><Share id={id} done={() => setAsk(null)} /></DialogContent></Dialog>
      <Dialog open={ask === 'comments'} onOpenChange={(o) => !o && setAsk(null)}><DialogContent className="flex max-h-[85dvh] flex-col"><DialogTitle>Comments</DialogTitle><DialogDescription>{v.sender} and everyone who can open this proposal reads them.</DialogDescription><Talk id={id} v={v} put={put} /></DialogContent></Dialog>
    </div>
  );
}
const Line = ({ a, b }: { a: string; b: string }) => <div className="flex justify-between gap-4 tabular-nums"><span>{a}</span><span className="font-medium">{b}</span></div>;
const Plan = ({ title, children }: { title: string; children: ReactNode }) => <section className="animate-enter space-y-3 rounded-card bg-white p-6 text-sm shadow-soft sm:px-12"><h2 className="text-xl">{title}</h2>{children}</section>;
function Done({ id, v, put }: { id: string; v: ClientViewDto; put: (v: ClientViewDto) => void }) {
  const [busy, setBusy] = useState(''), a = v.acceptance, pay = async (paymentId: string) => { setBusy(paymentId); try { const { url } = await api<{ url: string | null }>(`/p/${id}/pay`, json({ paymentId })); if (url) return window.location.assign(url); put(await api(`/p/${id}`)); } catch (e) { toast.error(errorMessage(e)); } setBusy(''); };
  const owed = v.payments.some((x) => ['DUE', 'FAILED', 'PAST_DUE'].includes(x.status));
  return <section aria-label="Accepted" className="animate-enter space-y-6 rounded-card bg-white p-6 shadow-soft sm:px-12 sm:py-10">
    <div className="group flex flex-col items-center gap-5 text-center"><div className="relative"><Folder tone="orange" papers={<SignaturePaper />} /><CheckCircleIcon size={44} weight="fill" className="absolute -bottom-2 -right-2 rounded-full bg-white text-[#1a9a49]" /></div><h1 className="text-3xl">{a ? 'Accepted. Thank you' : 'This proposal was accepted'}</h1>{a && <p className="text-muted-foreground">Signed by {a.name}, {dateTime(a.at)}.</p>}{a && (a.pdf === 'READY' ? <Button onClick={() => void openPdf(`/p/${id}/pdf`)}><DownloadSimpleIcon />Download signed PDF</Button> : <p role="status" className="text-sm text-muted-foreground">{a.pdf === 'PROCESSING' ? 'Your signed copy is being made.' : 'Your signed copy takes longer than usual. We email it to you.'}</p>)}</div>
    {v.payments.length > 0 && <div className="space-y-3"><h2 className="text-xl">Payment</h2><ul className="space-y-2">{v.payments.map((x) => { const due = ['DUE', 'FAILED', 'PAST_DUE'].includes(x.status), now = Date.parse(x.dueAt) <= Date.now(); return <li key={x.id} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-tile p-4 text-sm"><div className="min-w-0 flex-1 basis-40"><p className="font-medium">{x.label}</p><p className="text-xs text-muted-foreground">{x.error ?? payLine(x)}</p></div><span className="text-lg font-medium tabular-nums">{money(x.amount, x.currency)}</span>{due && v.canPayOnline ? <Button variant={now ? 'default' : 'outline'} disabled={!!busy} aria-label={`Pay ${x.label}`} onClick={() => void pay(x.id)}>{busy === x.id ? 'One moment' : x.status === 'FAILED' ? 'Try again' : now ? 'Pay now' : 'Pay early'}</Button> : <PayPill s={x.status} />}</li>; })}</ul>
      {owed && v.payText && <p className="whitespace-pre-wrap rounded-2xl border p-4 text-sm">{v.payText}</p>}{owed && !v.canPayOnline && !v.payText && <p className="text-sm text-muted-foreground">{v.sender} tells you how to pay.</p>}</div>}
  </section>;
}
function Accept({ open, close, id, v, selection, put }: { open: boolean; close: () => void; id: string; v: ClientViewDto; selection: Selection; put: (v: ClientViewDto) => void }) {
  const [name, setName] = useState(v.me.name), [image, setImage] = useState<{ method: 'DRAW' | 'TYPE' | 'UPLOAD'; image: string } | null>(null), [drawing, setDrawing] = useState(false), [yes, setYes] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), sign = useRef<HTMLButtonElement>(null);
  const c = v.content!, t = totals(tablesOf(c), selection), rows = sumRows(t, c.currency).filter((r) => r.strong), first = planPayments(t, c.payment, new Date()).filter((x) => x.kind === 'ONE_OFF')[0];
  const go = async () => { setBusy(true); setProblem(''); try { const x = await api<ClientViewDto>(`/p/${id}/accept`, json({ version: v.version, selection, expected: { once: t.once.total, month: t.month.total, year: t.year.total }, name, signature: image, consent: CONSENT_VERSION })); put(x); close(); window.scrollTo({ top: 0 }); } catch (e) { setProblem(errorMessage(e)); if (e instanceof ApiError && e.status === 409) api<ClientViewDto>(`/p/${id}`).then(put, () => {}); } setBusy(false); };
  return <><Dialog open={open && !drawing} onOpenChange={(o) => !o && !busy && close()}><DialogContent className="max-h-[94dvh] overflow-y-auto"><DialogTitle>Accept and sign</DialogTitle><DialogDescription>You accept “{v.title}” from {v.sender}, exactly as shown on the page.</DialogDescription>
    <FormProblem>{problem}</FormProblem>
    {tablesOf(c).some((x) => x.items.length) && <div className="space-y-2 rounded-2xl bg-tile p-4 text-sm">{rows.map((r) => <Line key={r.label} a={r.label} b={r.value} />)}{first && <Line a={`Due now, ${first.label.toLowerCase()}`} b={money(first.amount, c.currency)} />}</div>}
    <FormField label="Your full name" value={name} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value)} />
    <div className="space-y-2"><p className="text-sm font-medium">Your signature</p><button ref={sign} type="button" aria-label={image ? 'Change your signature' : 'Add your signature'} onClick={() => setDrawing(true)} className="flex h-28 w-full items-center justify-center rounded-2xl border border-dashed border-[#a9a99f] bg-tile p-3 text-sm transition-colors duration-200 hover:bg-segment">{image ? <img src={`data:image/png;base64,${image.image}`} alt="Your signature" className="h-full animate-enter object-contain mix-blend-multiply" /> : <span className="flex items-center gap-2"><PencilLineIcon size={18} />Press to sign</span>}</button></div>
    <div tabIndex={0} role="region" aria-label="Terms for signing electronically" className="max-h-24 space-y-2 overflow-y-auto rounded-xl bg-tile p-3 text-sm text-menu">{CONSENT_TEXT.map((x) => <p key={x}>{x}</p>)}</div>
    <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={yes} onChange={(e) => setYes(e.target.checked)} className="size-5 shrink-0 accent-[#5c8514]" />I accept this proposal and agree to sign electronically</label>
    <Button size="lg" className="w-full" disabled={!yes || !image || !name.trim() || busy} onClick={go}>{busy ? 'One moment' : 'Accept and sign'}</Button></DialogContent></Dialog>
    <SignatureDialogFor kind="SIGNATURE" open={open && drawing} onOpenChange={(o) => !o && setDrawing(false)} onChoose={() => setDrawing(false)} source={{ name, saved: [], note: 'It is used for this proposal only.', create: async ({ kind, method, image: data }) => { setImage({ method, image: data }); return { id: '', kind, method, url: '', width: 0, height: 0, createdAt: '' }; } }} /></>;
}
function Decline({ id, put }: { id: string; put: (v: ClientViewDto) => void }) { const f = useZodForm(endBody, async (body) => put(await api(`/p/${id}/decline`, json(body)))); return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Reason (optional)" name="reason" maxLength={500} error={f.errors.reason} /><SubmitButton busy={f.busy}>Decline proposal</SubmitButton></form>; }
function Share({ id, done }: { id: string; done: () => void }) { const f = useZodForm(shareBody, async (body) => { await api(`/p/${id}/share`, json(body)); toast(`We emailed ${body.name}.`); done(); }); return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Their name" name="name" error={f.errors.name} /><FormField label="Their email" name="email" type="email" error={f.errors.email} /><SubmitButton busy={f.busy}>Share</SubmitButton></form>; }
function Talk({ id, v, put }: { id: string; v: ClientViewDto; put: (v: ClientViewDto) => void }) {
  const form = useRef<HTMLFormElement>(null), end = useRef<HTMLLIElement>(null), f = useZodForm(guestCommentBody, async (body) => { put(await api(`/p/${id}/comments`, json(body))); form.current?.reset(); });
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [v.comments.length]);
  return <><ul tabIndex={0} aria-label="Comments so far" className="min-h-0 flex-1 space-y-4 overflow-y-auto rounded outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">{v.comments.map((c) => <li key={c.id} className={cn('flex animate-enter gap-3 text-sm', c.parentId && 'pl-8')}><Avatar name={c.author} className={cn('size-8', c.client && 'bg-[#9A3B12]')} /><div className="min-w-0"><p><span className="font-medium">{c.mine ? 'You' : c.author}</span> <span className="text-xs text-muted-foreground">{timeAgo(c.createdAt)}</span></p><p className="whitespace-pre-wrap break-words">{c.body}</p></div></li>)}{!v.comments.length && <li className="py-4 text-center text-sm text-muted-foreground">Ask a question before you decide.</li>}<li ref={end} aria-hidden /></ul>
    <form ref={form} onSubmit={f.onSubmit} noValidate className="space-y-2"><FormProblem>{f.problem?.message ?? f.errors.body}</FormProblem><textarea name="body" aria-label="Your comment" rows={3} maxLength={4000} className="w-full resize-none rounded-xl border border-input px-3 py-2.5 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50" /><SubmitButton busy={f.busy}>Send comment</SubmitButton></form></>;
}
