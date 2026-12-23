'use client';
import { type AddinsDto, type AppLoginDto, type DevicesDto, LINKED_APPS, type LinkCodeDto, type LinkedApp, type PasskeyDto, passkeyOptionsBody } from '@/shared';
import { DeviceMobileIcon, FileDocIcon, FingerprintIcon, EnvelopeSimpleIcon, MicrosoftOutlookLogoIcon, TrashIcon } from '@phosphor-icons/react';
import { startRegistration, WebAuthnError } from '@simplewebauthn/browser';
import { type ReactNode, useEffect, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, errorMessage, json } from '@/lib/api';
import { shortDate } from '@/lib/format';
import { type AlertState, alertState, deviceLabel, startAlerts, stopAlerts } from '@/lib/push';
import { box, Confirm, LoadError, Loading } from './parts';

const Head = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => <div className="flex flex-wrap items-start justify-between gap-4"><div className="max-w-xl"><h2 className="text-xl">{title}</h2><p className="mt-1 text-sm text-muted-foreground">{text}</p></div>{children}</div>;
const Row = ({ icon, name, text, remove }: { icon: ReactNode; name: string; text: string; remove: () => void }) => <li className="flex items-center gap-3 rounded-2xl border bg-panel p-3 pl-4"><span aria-hidden className="shrink-0">{icon}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{name}</span><span className="block truncate text-xs text-muted-foreground">{text}</span></span><button aria-label={`Remove ${name}`} onClick={remove} className="rounded-lg p-2.5 text-menu hover:bg-segment"><TrashIcon size={17} /></button></li>;
const used = (x: { createdAt: string; lastUsedAt: string | null }) => `Added ${shortDate(x.createdAt)}${x.lastUsedAt ? `, last used ${shortDate(x.lastUsedAt)}` : ''}`;

export function Passkeys() {
  const { data, error, mutate } = useSWR<{ items: PasskeyDto[] }>('/passkeys', api), [adding, setAdding] = useState(false), [removing, setRemoving] = useState<PasskeyDto | null>(null);
  const f = useZodForm(passkeyOptionsBody, async (body) => {
    const optionsJSON = await api<Parameters<typeof startRegistration>[0]['optionsJSON']>('/passkeys/options', json(body));
    try { await api('/passkeys', json({ name: deviceLabel(), response: await startRegistration({ optionsJSON }) })); }
    catch (e) { if (!(e instanceof WebAuthnError) && !(e instanceof DOMException)) throw e; toast.error(e instanceof WebAuthnError && e.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' ? 'This device is already added.' : 'Nothing was added. Your device stopped or the time ran out.'); return setAdding(false); }
    setAdding(false); await mutate(); toast('Added. You can log in with it from now on.');
  });
  return <section className={box}><Head title="Face ID, fingerprint or security key" text="Log in without typing a password. Your face or finger never leaves your device; we only learn that it matched."><Button variant="outline" onClick={() => setAdding(true)}><FingerprintIcon />Add this device</Button></Head>
    {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading rows={1} /> : data.items.length ? <ul className="space-y-2">{data.items.map((p) => <Row key={p.id} icon={<FingerprintIcon size={22} />} name={p.name} text={used(p)} remove={() => setRemoving(p)} />)}</ul> : <p className="text-sm text-muted-foreground">No device added yet.</p>}
    <Dialog open={adding} onOpenChange={setAdding}><DialogContent><DialogTitle>Add this device</DialogTitle><DialogDescription>Enter your password first. Then your device asks for your face, finger or PIN.</DialogDescription>{adding && <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Password" name="password" type="password" autoComplete="current-password" autoFocus error={f.errors.password} /><SubmitButton busy={f.busy}>Continue</SubmitButton></form>}</DialogContent></Dialog>
    <Confirm open={!!removing} onClose={() => setRemoving(null)} title={`Remove ${removing?.name}?`} text="It can no longer log in to your account. Your password still works." yes="Remove" act={async () => { await api(`/passkeys/${removing!.id}`, json({}, 'DELETE')); await mutate(); }} />
  </section>;
}

export function Alerts() {
  const { data, mutate } = useSWR<DevicesDto>('/devices', api), [state, setState] = useState<AlertState>(), [busy, setBusy] = useState(false);
  useEffect(() => { void alertState().then(setState); }, []);
  const turn = async (on: boolean) => { setBusy(true); try { if (on) setState(await startAlerts()); else { await stopAlerts(); setState('off'); } await mutate(); } catch { toast.error('That did not work on this device. Try again later.'); } setBusy(false); };
  return <section className={box}><Head title="Alerts" text="Get a message on this device when someone asks you to sign, or when something happens with what you sent.">{(state === 'on' || state === 'off') && <Button variant="outline" disabled={busy} onClick={() => void turn(state === 'off')}>{busy ? 'One moment' : state === 'on' ? 'Turn off here' : 'Turn on here'}</Button>}</Head>
    {state === 'blocked' && <p className="text-sm text-muted-foreground">This device blocks alerts from this site. Allow them in the settings of your browser or phone, then come back.</p>}
    {state === 'unsupported' && <p className="text-sm text-muted-foreground">Alerts do not work here. On an iPhone, add this site to your home screen first and open it from there.</p>}
    {!!data?.items.length && <ul className="space-y-2">{data.items.map((d) => <Row key={d.id} icon={<DeviceMobileIcon size={22} />} name={d.name || 'Device'} text={`Since ${shortDate(d.createdAt)}`} remove={async () => { try { await api(`/devices/${d.id}`, json({}, 'DELETE')); await mutate(); } catch (e) { toast.error(errorMessage(e)); } }} />)}</ul>}
  </section>;
}

const APPS: { app: LinkedApp; icon: ReactNode; text: string; manifest?: string; steps: string }[] = [
  { app: 'GMAIL', icon: <EnvelopeSimpleIcon size={24} />, text: 'Sign or send a file from an email you have open.', steps: 'Open the add-on at the right side of Gmail and type this code.' },
  { app: 'OUTLOOK', icon: <MicrosoftOutlookLogoIcon size={24} />, text: 'Sign or send an attachment, and reply with the signed copy.', manifest: '/addin/outlook/manifest.xml', steps: 'Open the add-in in Outlook and type this code.' },
  { app: 'WORD', icon: <FileDocIcon size={24} />, text: 'Compare a contract with your team’s rules, start a negotiation or send it for signature.', manifest: '/addin/word/manifest.xml', steps: 'Open the add-in in Word and type this code.' },
];
export function Addins() {
  const { data, error, mutate } = useSWR<AddinsDto>('/app-logins', api), [code, setCode] = useState<(LinkCodeDto & { app: LinkedApp }) | null>(null), [busy, setBusy] = useState(''), [removing, setRemoving] = useState<AppLoginDto | null>(null);
  const link = async (app: LinkedApp) => { setBusy(app); try { setCode({ ...(await api<LinkCodeDto>('/app-logins/code', json({ app }))), app }); } catch (e) { toast.error(errorMessage(e)); } setBusy(''); };
  return <section className={box}><Head title="Gmail, Outlook and Word" text="Work with your documents without leaving your email or your text. Each app reaches only what it needs, for the team you have open now." />
    {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading rows={3} /> : <ul className="grid gap-3 md:grid-cols-3">{APPS.map((a) => { const off = a.app === 'GMAIL' && !data.gmail; return <li key={a.app} className="flex flex-col gap-4 rounded-2xl border bg-panel p-4"><div className="space-y-2">{a.icon}<h3 className="text-base">{LINKED_APPS[a.app]}</h3><p className="text-sm text-muted-foreground">{a.text}</p></div><div className="mt-auto flex flex-wrap gap-2">{off ? <p className="text-xs text-muted-foreground">Not set up on this server yet.</p> : <Button size="sm" variant="outline" disabled={!!busy} aria-label={`Get a code for ${LINKED_APPS[a.app]}`} onClick={() => void link(a.app)}>{busy === a.app ? 'One moment' : 'Get a code'}</Button>}{a.manifest && <Button size="sm" variant="ghost" asChild><a href={a.manifest} download aria-label={`Add-in file for ${LINKED_APPS[a.app]}`}>Add-in file</a></Button>}</div></li>; })}</ul>}
    {!!data?.items.length && <><h3 className="text-base">Connected now</h3><ul className="space-y-2">{data.items.map((x) => <Row key={x.id} icon={APPS.find((a) => a.app === x.app)!.icon} name={x.account ? `${LINKED_APPS[x.app]}, ${x.account}` : LINKED_APPS[x.app]} text={used(x)} remove={() => setRemoving(x)} />)}</ul></>}
    <Dialog open={!!code} onOpenChange={(o) => { if (!o) { setCode(null); void mutate(); } }}><DialogContent><DialogTitle>Connect {code && LINKED_APPS[code.app]}</DialogTitle><DialogDescription>{code && APPS.find((a) => a.app === code.app)!.steps} It works once, for 5 minutes. Never give it to anyone.</DialogDescription>{code && <p aria-label="Code" className="rounded-2xl bg-tile py-6 text-center font-mono text-3xl tracking-widest">{code.code.slice(0, 4)} {code.code.slice(4)}</p>}<Button onClick={() => { setCode(null); void mutate(); }}>Done</Button></DialogContent></Dialog>
    <Confirm open={!!removing} onClose={() => setRemoving(null)} title={`Disconnect ${removing ? LINKED_APPS[removing.app] : ''}?`} text="It can no longer reach your documents. Connect it again with a new code." yes="Disconnect" act={async () => { await api(`/app-logins/${removing!.id}`, json({}, 'DELETE')); await mutate(); }} />
  </section>;
}
