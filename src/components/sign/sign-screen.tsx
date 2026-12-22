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
import { api, ApiError, errorMessage, json, setEmbedSession } from '@/lib/api';
import { keepSession, keptSession, tell } from '@/lib/embed';
import { browserLang, LangProvider, useT } from '@/lib/lang';
import { LanguagePicker } from './language-picker';
const Desk = dynamic(() => import('./desk').then((m) => m.Desk), { ssr: false });

/** The secret part of the link is swapped for a cookie at once and removed from the address bar. Inside another site it becomes a session for this frame. */
async function load(id: string, embedded: boolean): Promise<SignViewDto> {
  const token = /#token=([\w-]+)/.exec(window.location.hash)?.[1];
  if (embedded && !token) setEmbedSession(keptSession(id));
  if (token) {
    window.history.replaceState(window.history.state, '', window.location.pathname + (embedded ? window.location.search : ''));
    if (embedded) { const { session } = await api<{ session: string }>(`/sign/${id}/open`, json({ token, embed: true })); setEmbedSession(session); keepSession(id, session); }
    else await api(`/sign/${id}/open`, json({ token }));
  }
  return api(`/sign/${id}`);
}
const picked = (id: string) => { try { const l = sessionStorage.getItem(`lang:${id}`); return l && Object.hasOwn(LANGUAGES, l) ? (l as Language) : null; } catch { return null; } };
export function SignScreen({ id, origin }: { id: string; /** The site this is shown in, once we know the team allows it. */ origin?: string }) {
  const { data: view, error, mutate } = useSWR(['sign', id], () => load(id, !!origin), { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false, refreshInterval: (v) => (v?.state === 'DONE' ? 4000 : 0) });
  useEffect(() => { const again = () => { if (window.location.hash.startsWith('#token=')) void mutate(); }; window.addEventListener('hashchange', again); return () => window.removeEventListener('hashchange', again); }, [mutate]);
  const [handed, setHanded] = useState<'signed' | 'declined' | null>(null);
  const [chosen, setChosen] = useState<Language | null>(null), [guess, setGuess] = useState<Language>('en');
  useEffect(() => { setChosen(picked(id)); setGuess(browserLang()); }, [id]);
  const setLang = (l: Language) => { setChosen(l); try { sessionStorage.setItem(`lang:${id}`, l); } catch { /* storage can be switched off */ } };
  useBrandColor(view?.brand);
  const before = useRef<SignViewDto['state'] | null>(null), state = view?.state, ended = view?.envelope?.status, failed = !!error && !view;
  useEffect(() => {
    if (failed) tell(origin, 'expired', id);
    if (!state) return;
    if (!before.current) tell(origin, 'ready', id);
    else if (before.current === 'OPEN' && state !== 'OPEN') tell(origin, state === 'CLOSED' ? (ended === 'DECLINED' ? 'declined' : 'closed') : 'signed', id);
    before.current = state;
  }, [state, ended, failed, origin, id]);
  return <LangProvider lang={chosen ?? view?.recipient.language ?? guess}><Body id={id} embedded={!!origin} view={view} error={error} mutate={async () => { await mutate(); }} handed={handed} setHanded={setHanded} setLang={setLang} /></LangProvider>;
}
function Body({ id, embedded, view, error, mutate, handed, setHanded, setLang }: { id: string; embedded: boolean; view: SignViewDto | undefined; error: unknown; mutate: () => Promise<void>; handed: 'signed' | 'declined' | null; setHanded: (h: 'signed' | 'declined') => void; setLang: (l: Language) => void }) {
  const t = useT();
  if (handed) return <Card brand={view?.brand} art={<Folder tone="teal" />} title={t(handed === 'signed' ? 'Thank you. You are done' : 'You declined')}><p>{t('Please hand the device back to {sender}.', { sender: view?.envelope?.sender ?? '' })}</p><Button asChild variant="outline"><Link href="/login">{t('Log in again')}</Link></Button></Card>;
  const gone = error instanceof ApiError && (error.status === 410 || error.status === 401 || error.status === 400);
  if (gone) return <Card art={<Folder tone="blue" />} title={t(error.status === 401 && !embedded ? 'Open this from your email' : 'This link no longer works')}><p>{t(embedded ? 'Go back and open it again.' : error.status === 401 ? 'Use the button in the email you received. If you have an account, you can also find it under To sign.' : error.status === 410 ? error.message : 'Check that you opened the whole link from the email.')}</p>{!embedded && <p>{t('Ask the sender to send it again if you still need it.')}</p>}</Card>;
  if (error && !view) return <Card art={<Folder tone="blue" />} title={t('We could not open this')}><p>{t(errorMessage(error))}</p><Button onClick={() => void mutate()}>{t('Try again')}</Button></Card>;
  if (!view) return <main id="main" className="h-dvh animate-pulse bg-tile" aria-label={t('Loading')} />;
  const env = view.envelope;
  if (view.state === 'CODE') return <Code id={id} view={view} setLang={setLang} done={() => void mutate()} />;
  if (view.state === 'CLOSED') return <Card brand={view.brand} art={<Folder tone="blue" />} title={t('This request is closed')}><p>{t('{title} from {sender} can no longer be signed.', { title: env!.title, sender: env!.sender })}</p></Card>;
  if (view.state === 'OPEN') return <Desk id={id} view={view} refresh={mutate} handBack={setHanded} setLang={setLang} />;
  return <Finished id={id} view={view} />;
}
export function Card({ art, title, children, brand }: { brand?: BrandDto | null; art: ReactNode; title: string; children: ReactNode }) {
  const t = useT();
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center gap-10 bg-frame p-4 pt-8"><BrandLogo brand={brand} />
      <div className="group my-auto flex w-full max-w-lg animate-enter flex-col items-center gap-5 rounded-panel bg-white px-6 py-12 text-center shadow-soft sm:px-12">{art}<h1 className="text-3xl">{title}</h1><div className="flex w-full flex-col items-center gap-5 text-muted-foreground">{children}</div></div>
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
      {sent ? <form onSubmit={f.onSubmit} noValidate className="w-full max-w-xs space-y-4 text-left text-foreground"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus error={f.errors.code} /><SubmitButton busy={f.busy}>Continue</SubmitButton></form> : null}
      <Button variant={sent ? 'ghost' : 'default'} disabled={busy} onClick={send}>{t(sent ? 'Send a new code' : sms ? 'Text me a code' : 'Email me a code')}</Button>
      <LanguagePicker set={setLang} />
    </Card>
  );
}
function Finished({ id, view }: { id: string; view: SignViewDto }) {
  const ready = view.state === 'COMPLETED', env = view.envelope!, role = view.recipient.role, t = useT();
  const get = async (doc: string) => { try { window.location.assign((await api<{ url: string }>(`/sign/${id}/documents/${doc}/file?kind=final&download=1`)).url); } catch (e) { toast.error(t(errorMessage(e))); } };
  return (
    <Card brand={view.brand} art={<div className="relative"><Folder tone="orange" papers={<SignaturePaper />} /><CheckCircleIcon size={44} weight="fill" className="absolute -bottom-2 -right-2 animate-enter stagger rounded-full bg-white text-[#1a9a49]" style={{ '--i': 5 } as React.CSSProperties} /></div>} title={t(ready ? 'Everyone is done' : role === 'APPROVER' ? 'Approved. Thank you' : 'Signed. Thank you')}>
      <p>{t(ready ? '{title} is complete. Download your copy and keep it somewhere safe.' : 'We will email you the finished copy of {title} when everyone is done.', { title: env.title })}{view.test && ` ${t('This is a test. It has no legal effect.')}`}</p>
      {ready && <ul className="w-full space-y-2">{view.documents.map((d) => <li key={d.id} className="flex items-center justify-between gap-3 rounded-2xl border bg-tile p-3 pl-4 text-left text-foreground"><span className="truncate text-sm font-medium">{d.name}</span><Button size="sm" aria-label={t('Download {name}', { name: d.name })} onClick={() => get(d.id)}><DownloadSimpleIcon />{t('Download')}</Button></li>)}</ul>}
    </Card>
  );
}
