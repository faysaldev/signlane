'use client';
import { type BrandDto, type Language, LANGUAGES, signCodeBody, type SignViewDto } from '@/shared';
import { CheckCircleIcon, DownloadSimpleIcon } from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { Folder, SignaturePaper } from '@/components/art/folder';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { BrandLogo, useBrandColor } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { api, ApiError, errorMessage, json, setEmbedSession, toError } from '@/lib/api';
import '@/lib/sign-early';
import { keepSession, keptSession, tell } from '@/lib/embed';
import { bridge } from '@/lib/native';
import { browserLang, LangProvider, useT } from '@/lib/lang';
import { type Held, sendHeld, dropHeld, useHeld } from '@/lib/offline';
import { AGAIN, KEPT } from './waiting';
import { ServiceWorker } from '@/components/app/install';
import { PageLines } from '@/components/editor/skeleton';
import { LanguagePicker } from './language-picker';
const Desk = dynamic(() => import('./desk').then((m) => m.Desk), { ssr: false });
// Almost everyone who comes here gets to the desk, so it is fetched next to the request and not after it.
if (typeof window !== 'undefined') void import('./desk').catch(() => {});
/** Links whose secret part did not reach the server yet, so trying again still works. */
const unsent = new Map<string, string>();

/** The secret part of the link is swapped for a cookie at once and removed from the address bar. Inside another site it becomes a session for this frame. */
async function load(id: string, embedded: boolean): Promise<SignViewDto> {
  const early = window.__sign;
  if (early && !embedded) {
    window.__sign = undefined;
    if (early.id === id && !window.location.hash.startsWith('#token=')) {
      const r = await early.result;
      if (r.token && !r.opened && (!r.status || r.status >= 500)) unsent.set(id, r.token);
      if (r.status < 200 || r.status >= 300) throw toError(r.status, r.text);
      return JSON.parse(r.text) as SignViewDto;
    }
  }
  const token = /#token=([\w-]+)/.exec(window.location.hash)?.[1] ?? unsent.get(id);
  if (embedded && !token) setEmbedSession(keptSession(id));
  if (token) {
    unsent.set(id, token);
    window.history.replaceState(window.history.state, '', window.location.pathname + (embedded ? window.location.search : ''));
    if (embedded) { const { session } = await api<{ session: string }>(`/sign/${id}/open`, json({ token, embed: true })); setEmbedSession(session); keepSession(id, session); }
    else await api(`/sign/${id}/open`, json({ token }));
    unsent.delete(id);
  }
  return api(`/sign/${id}`);
}
const picked = (id: string) => { try { const l = sessionStorage.getItem(`lang:${id}`); return l && Object.hasOwn(LANGUAGES, l) ? (l as Language) : null; } catch { return null; } };
export function SignScreen({ id, origin }: { id: string; /** The site this is shown in, once we know the team allows it. */ origin?: string }) {
  const { data: view, error, mutate } = useSWR(['sign', id], () => load(id, !!origin), { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false, refreshInterval: (v) => (v?.state === 'DONE' || v?.recipient.id?.status === 'WAITING' ? 4000 : 0) });
  useEffect(() => { const again = () => { if (window.location.hash.startsWith('#token=')) void mutate(); }; window.addEventListener('hashchange', again); return () => window.removeEventListener('hashchange', again); }, [mutate]);
  // Finished without a connection: the answers wait on this device until the server has them.
  const all = useHeld(), held = all?.find((h) => h.id === id), waited = useRef(false);
  useEffect(() => { if (held) { waited.current = true; if (view) void sendHeld(); } else if (all && waited.current) { waited.current = false; try { sessionStorage.removeItem(`sign:${id}`); } catch { /* storage can be switched off */ } void mutate(); } }, [all, held, view, id, mutate]);
  const [handed, setHanded] = useState<'signed' | 'declined' | null>(null);
  const [chosen, setChosen] = useState<Language | null>(null), [guess, setGuess] = useState<Language>('en');
  useEffect(() => { setChosen(picked(id)); setGuess(browserLang()); }, [id]);
  const setLang = (l: Language) => { setChosen(l); try { sessionStorage.setItem(`lang:${id}`, l); } catch { /* storage can be switched off */ } };
  useBrandColor(view?.brand);
  const before = useRef<SignViewDto['state'] | null>(null), state = view?.state, ended = view?.envelope?.status, failed = !!error && !view;
  const reason = error instanceof ApiError ? error.fields.reason : undefined;
  useEffect(() => { if (reason && before.current) { before.current = null; tell(origin, reason === 'DECLINED' ? 'declined' : 'closed', id); } }, [reason, origin, id]);
  useEffect(() => {
    if (failed) tell(origin, 'expired', id);
    if (!state) return;
    if (!before.current) tell(origin, 'ready', id);
    else if (before.current === 'OPEN' && state !== 'OPEN') tell(origin, state === 'CLOSED' ? (ended === 'DECLINED' ? 'declined' : 'closed') : 'signed', id);
    before.current = state;
  }, [state, ended, failed, origin, id]);
  return <LangProvider lang={chosen ?? view?.recipient.language ?? guess}>{!origin && <ServiceWorker />}<Body held={held} ready={!!all} id={id} embedded={!!origin} view={view} error={error} mutate={async () => { await mutate(); }} handed={handed} setHanded={setHanded} setLang={setLang} /></LangProvider>;
}
function Body({ held, ready, id, embedded, view, error, mutate, handed, setHanded, setLang }: { held: Held | undefined; /** The device was asked whether answers wait on it. */ ready: boolean; id: string; embedded: boolean; view: SignViewDto | undefined; error: unknown; mutate: () => Promise<void>; handed: 'signed' | 'declined' | null; setHanded: (h: 'signed' | 'declined') => void; setLang: (l: Language) => void }) {
  const t = useT();
  if (handed) return <Card brand={view?.brand} art={<Folder tone="teal" />} title={t(handed === 'signed' ? 'Thank you. You are done' : 'You declined')}><p>{t('Please hand the device back to {sender}.', { sender: view?.envelope?.sender ?? '' })}</p><Button asChild variant="outline"><Link href="/login">{t('Log in again')}</Link></Button></Card>;
  if (held && view?.state !== 'DONE' && view?.state !== 'COMPLETED') return <Card brand={view?.brand} art={<Folder tone={held.problem ? 'blue' : 'orange'} papers={held.problem ? undefined : <SignaturePaper />} />} title={t(held.problem ? 'We could not send your answers' : 'Signed on this device')}>
    <p aria-live="polite">{held.problem ? `${t(held.problem)} ${t('Nothing was signed.')}` : t(held.link ? AGAIN : KEPT)}</p>
    {held.problem ? <Button onClick={() => void dropHeld(id)}>{t('Open the request')}</Button> : <Button variant="outline" onClick={() => void sendHeld()}>{t('Send now')}</Button>}</Card>;
  const gone = error instanceof ApiError && (error.status === 410 || error.status === 401 || error.status === 400);
  const why = gone ? REASONS[error.fields.reason ?? ''] : undefined;
  if (why) return <Card brand={view?.brand} art={<Folder tone={why.over ? 'teal' : 'blue'} />} title={t(why.title)}><p>{t((error as ApiError).message)}</p>{why.over && !embedded && <p>{t('You can close this page now.')}</p>}</Card>;
  if (gone) return <Card art={<Folder tone="blue" />} title={t(error.status === 401 && !embedded ? 'Open this from your email' : 'This link no longer works')}><p>{t(embedded ? 'Go back and open it again.' : error.status === 401 ? 'Use the button in the email you received. If you have an account, you can also find it under To sign.' : error.status === 410 ? error.message : 'Check that you opened the whole link from the email.')}</p>{!embedded && <p>{t('Ask the sender to send it again if you still need it.')}</p>}</Card>;
  if (error && !view) return <Card art={<Folder tone="blue" />} title={t('We could not open this')}><p>{t(errorMessage(error))}</p><Button onClick={() => void mutate()}>{t('Try again')}</Button></Card>;
  if (!view || !ready) return <Opening />;
  const env = view.envelope;
  if (view.state === 'CODE' && view.recipient.code === 'ID') return <ShowId id={id} view={view} embedded={embedded} look={mutate} setLang={setLang} />;
  if (view.state === 'CODE') return <Code id={id} view={view} setLang={setLang} done={() => void mutate()} />;
  if (view.state === 'CLOSED') return <Card brand={view.brand} art={<Folder tone="blue" />} title={t('This request is closed')}><p>{t('{title} from {sender} can no longer be signed.', { title: env!.title, sender: env!.sender })}</p></Card>;
  if (view.state === 'OPEN') return <Desk id={id} view={view} refresh={mutate} handBack={setHanded} setLang={setLang} />;
  return <Finished id={id} view={view} />;
}
/** The shape of the signing page, sent with the page itself, so a slow phone shows something at once. */
function Opening() {
  const t = useT();
  return (
    <main id="main" className="flex h-dvh flex-col bg-frame">
      <div className="flex h-16 shrink-0 items-center justify-between bg-raised px-5"><span className="h-5 w-32 animate-pulse rounded-full bg-segment" /><span className="h-9 w-24 animate-pulse rounded-lg bg-segment" /></div>
      <div className="flex min-h-0 flex-1 flex-col items-center gap-5 overflow-hidden p-4 pt-6"><p role="status" className="text-sm text-muted-foreground">{t('Loading the document')}</p><div className="relative aspect-[1/1.414] w-full max-w-[820px] shrink-0 paper bg-white shadow-soft"><PageLines /></div></div>
    </main>
  );
}
/** What happened to a link that worked before. The server only tells people who had the real link. */
const REASONS: Record<string, { title: string; /** Nothing is left to do. */ over?: boolean } | undefined> = {
  DECLINED: { title: 'You declined this request', over: true }, PASSED_ON: { title: 'You passed this on', over: true }, STOPPED: { title: 'This request was stopped', over: true }, CANCELLED: { title: 'This request was cancelled', over: true },
  EXPIRED: { title: 'The time to sign is over' }, FINISHED: { title: 'This request is complete' }, REPLACED: { title: 'This link no longer works' },
};
export function Card({ art, title, children, brand }: { brand?: BrandDto | null; art: ReactNode; title: string; children: ReactNode }) {
  const t = useT();
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center gap-10 bg-frame p-4 pt-8"><BrandLogo brand={brand} />
      <div className="group my-auto flex w-full max-w-lg animate-enter flex-col items-center gap-5 rounded-panel bg-raised px-6 py-12 text-center shadow-soft sm:px-12">{art}<h1 className="text-3xl">{title}</h1><div className="flex w-full flex-col items-center gap-5 text-muted-foreground">{children}</div></div>
      <Link href="/verify" target="_blank" className="rounded text-sm text-muted-foreground hover:underline">{t('Check a signed PDF')}</Link>
    </main>
  );
}
function Code({ id, view, done, setLang }: { id: string; view: SignViewDto; done: () => void; setLang: (l: Language) => void }) {
  const t = useT(), [sent, setSent] = useState(false), [busy, setBusy] = useState(false), sms = view.recipient.code === 'SMS', place = sms ? t('the phone number ending in {end}', { end: view.recipient.phoneEnd }) : view.recipient.email;
  const f = useZodForm(signCodeBody, async (body) => { await api(`/sign/${id}/code/check`, json(body)); done(); });
  const send = async () => { setBusy(true); try { await api(`/sign/${id}/code`, json()); if (sent) toast(t('We sent a new code.')); setSent(true); } catch (e) { toast.error(t(errorMessage(e))); } setBusy(false); };
  return (
    <Card brand={view.brand} art={<Folder tone="teal" />} title={t('Confirm it is you')}>
      <p className="break-words">{t(sent ? 'The sender asked for an extra check. We sent a 6 digit code to {place}.' : 'The sender asked for an extra check. We will send a 6 digit code to {place}.', { place })}</p>
      <p className="text-sm">{t('We ask for a new code each time you open the link, so that only you can read this.')}</p>
      {sent ? <form onSubmit={f.onSubmit} noValidate className="w-full max-w-xs space-y-4 text-left text-foreground"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus error={f.errors.code} /><SubmitButton busy={f.busy}>Continue</SubmitButton></form> : null}
      <Button variant={sent ? 'ghost' : 'default'} disabled={busy} onClick={send}>{t(sent ? 'Send a new code' : sms ? 'Text me a code' : 'Email me a code')}</Button>
      <LanguagePicker set={setLang} />
    </Card>
  );
}
/** The check itself happens on the partner's page. This page only asks our server how it went. */
function ShowId({ id, view, embedded, look, setLang }: { id: string; view: SignViewDto; embedded: boolean; look: () => Promise<void>; setLang: (l: Language) => void }) {
  const t = useT(), [busy, setBusy] = useState(false), c = view.recipient.id ?? { status: 'NONE' as const, problem: null, triesLeft: 0 }, waiting = c.status === 'WAITING';
  const start = async () => {
    // Opened at once, because browsers block windows that open later. The partner does not allow its page in a frame.
    const tab = embedded ? window.open('', '_blank') : null; setBusy(true);
    try { const { url } = await api<{ url: string }>(`/sign/${id}/identity`, json()); if (tab) { tab.opener = null; tab.location.replace(url); await look(); } else { window.location.assign(url); if (!bridge()) return; await look(); } /* the phone app opens it in the browser and stays here */ }
    catch (e) { tab?.close(); toast.error(t(errorMessage(e))); await look(); }
    setBusy(false);
  };
  return (
    <Card brand={view.brand} art={<Folder tone="teal" />} title={t('Show your ID')}>
      {c.problem && !waiting && <p role="alert" className="w-full rounded-2xl bg-danger-soft p-4 text-destructive">{t(c.problem)}</p>}
      <p aria-live="polite">{t(waiting ? 'We are waiting for the result. You can keep this page open.' : 'The sender asked for an ID check. A partner takes a photo of your ID and of your face. We only learn whether it matched and the name on it, never the photos.')}</p>
      {waiting && <div aria-hidden className="h-1.5 w-40 animate-pulse rounded-full bg-primary" />}
      {c.triesLeft > 0 ? <><Button variant={waiting ? 'outline' : 'default'} disabled={busy} onClick={() => void start()}>{t(waiting || c.problem ? 'Start again' : 'Start the ID check')}</Button><p className="text-sm">{t('Tries left today: {count}', { count: c.triesLeft })}</p></> : !waiting && <p>{t('You used every try for today. Try again tomorrow, or ask the sender for help.')}</p>}
      <LanguagePicker set={setLang} />
    </Card>
  );
}
function Finished({ id, view }: { id: string; view: SignViewDto }) {
  const ready = view.state === 'COMPLETED', env = view.envelope!, role = view.recipient.role, t = useT();
  const get = async (doc: string) => { try { window.location.assign((await api<{ url: string }>(`/sign/${id}/documents/${doc}/file?kind=final&download=1`)).url); } catch (e) { toast.error(t(errorMessage(e))); } };
  return (
    <Card brand={view.brand} art={<div className="relative"><Folder tone="orange" papers={<SignaturePaper />} /><CheckCircleIcon size={44} weight="fill" className="absolute -bottom-2 -right-2 animate-enter stagger rounded-full bg-panel text-good" style={{ '--i': 5 } as React.CSSProperties} /></div>} title={t(ready ? 'Everyone is done' : role === 'APPROVER' ? 'Approved. Thank you' : 'Signed. Thank you')}>
      <p>{t(ready ? '{title} is complete. Download your copy and keep it somewhere safe.' : 'We will email you the finished copy of {title} when everyone is done.', { title: env.title })}{view.test && ` ${t('This is a test. It has no legal effect.')}`}</p>
      {bridge() && <Button asChild variant="outline"><Link href="/dashboard">{t('Your documents')}</Link></Button>}
      {ready && <ul className="w-full space-y-2">{view.documents.map((d) => <li key={d.id} className="flex items-center justify-between gap-3 rounded-2xl border bg-tile p-3 pl-4 text-left text-foreground"><span className="truncate text-sm font-medium">{d.name}</span><Button size="sm" aria-label={t('Download {name}', { name: d.name })} onClick={() => get(d.id)}><DownloadSimpleIcon />{t('Download')}</Button></li>)}</ul>}
    </Card>
  );
}
