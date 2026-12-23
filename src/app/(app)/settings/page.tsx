'use client';
import { closeBody, delegationBody, LANGUAGES, updateMeBody, type UserDto } from '@/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import { mutate } from 'swr';
import { SelectField, Switch, Tabs, useCan } from '@/components/app/parts';
import { SettingsFrame, useSettings } from '@/components/app/settings';
import { TwoFactor } from '@/components/app/two-factor';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { api, errorMessage, json } from '@/lib/api';
import { shortDate } from '@/lib/format';
import { useMe } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';

export default function SettingsPage() {
  const { data: me } = useMe();
  return (
    <SettingsFrame>
      {me && <div className="grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-6"><Profile name={me.name} email={me.email} />{!me.sso && <TwoFactor on={me.twoFactorEnabled} />}<Look /><Region /><Notices /><Delegation now={me.delegation} /><Ai />{!me.sso && <DeleteAccount me={me} />}</div>}
    </SettingsFrame>
  );
}
const box = 'rounded-card border bg-tile p-6 space-y-5';
function Profile({ name, email }: { name: string; email: string }) {
  const f = useZodForm(updateMeBody, async (body) => { await mutate('/me', await api('/me', { method: 'PATCH', body }), { revalidate: false }); toast('Name saved.'); });
  return (
    <section className={box}>
      <h2 className="text-xl">Profile</h2>
      <form onSubmit={f.onSubmit} noValidate className="max-w-sm space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Name" name="name" defaultValue={name} error={f.errors.name} /><FormField label="Email" defaultValue={email} disabled /><SubmitButton busy={f.busy}>Save name</SubmitButton></form>
    </section>
  );
}
const MODES = [{ key: 'light', label: 'Light' }, { key: 'dark', label: 'Dark' }, { key: 'system', label: 'Same as this device' }] as const;
function Look() {
  const { prefs, save } = usePrefs();
  return (
    <section className={box}>
      <div><h2 className="text-xl">Look and shortcuts</h2><p className="mt-1 max-w-lg text-sm text-muted-foreground">Only you see this. Documents, proposals and the pages people sign on stay light.</p></div>
      <Tabs label="Colours" items={MODES} value={prefs.theme} onChange={(theme) => void save({ theme })} />
      <div className="flex flex-col items-start gap-4"><Switch checked={prefs.shortcuts} onChange={(e) => void save({ shortcuts: e.target.checked })}>Use single key shortcuts, such as ? for help</Switch><Switch checked={!prefs.startHidden} onChange={(e) => void save({ startHidden: !e.target.checked })}>Show the first steps on Overview until they are done</Switch></div>
    </section>
  );
}
const zones = () => { try { return Intl.supportedValuesOf('timeZone'); } catch { return []; } };
function Region() {
  const { prefs, save } = usePrefs(), device = Intl.DateTimeFormat().resolvedOptions().timeZone, all = [...new Set([...zones(), ...(prefs.timezone ? [prefs.timezone] : [])])];
  const now = new Date().toLocaleString('en-GB', { timeZone: prefs.timezone || undefined, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <section className={box}>
      <div><h2 className="text-xl">Language and time</h2><p className="mt-1 max-w-lg text-sm text-muted-foreground">The menus and settings of the app are in English. When someone asks you to sign, the emails and the signing page use the language you choose here.</p></div>
      <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <SelectField label="Language for signing" value={prefs.language} onChange={(e) => void save({ language: e.target.value as typeof prefs.language })}><option value="">What the sender chose</option>{Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</SelectField>
        <SelectField label="Time zone" hint={`It is ${now} there.`} value={prefs.timezone} onChange={(e) => void save({ timezone: e.target.value })}><option value="">Same as this device ({device.replaceAll('_', ' ')})</option>{all.map((z) => <option key={z} value={z}>{z.replaceAll('_', ' ')}</option>)}</SelectField>
      </div>
    </section>
  );
}
function Notices() {
  const { prefs, save } = usePrefs();
  return (
    <section className={box}>
      <div><h2 className="text-xl">Notifications</h2><p className="mt-1 max-w-lg text-sm text-muted-foreground">The bell at the top always keeps the full list. Requests for you to sign, codes and security messages are always emailed. Alerts on this device have their own switch, in the bell.</p></div>
      <div className="flex flex-col items-start gap-4">
        <Switch checked={prefs.emailUpdates} onChange={(e) => void save({ emailUpdates: e.target.checked })}>Email me when something I sent is signed, declined or needs an answer</Switch>
        <Switch checked={prefs.emailTeam} onChange={(e) => void save({ emailTeam: e.target.checked })}>Email me when a teammate mentions me or needs my approval</Switch>
      </div>
    </section>
  );
}
function Delegation({ now }: { now: UserDto['delegation'] }) {
  const today = new Date().toLocaleDateString('en-CA');
  const f = useZodForm(delegationBody, async (body) => { await api('/me/delegation', json(body, 'PUT')); await mutate('/me'); toast(`${body.name} signs for you in that time.`); }, () => ({ zone: new Date().getTimezoneOffset() }));
  return (
    <section className={box}>
      <div><h2 className="text-xl">Someone to sign while you are away</h2><p className="mt-1 max-w-lg text-sm text-muted-foreground">New requests to you go to them in this time. The history of each document shows that they signed in your place.</p></div>
      {now ? <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-panel p-4 text-sm"><p className="min-w-0"><span className="block font-medium">{now.name}</span><span className="block break-all text-muted-foreground">{now.email}</span><span className="text-muted-foreground">{shortDate(now.from)} to {shortDate(now.until)}</span></p><Button variant="outline" onClick={async () => { try { await api('/me/delegation', json({}, 'DELETE')); await mutate('/me'); toast('New requests come to you again.'); } catch (e) { toast.error(errorMessage(e)); } }}>Stop now</Button></div>
        : <form onSubmit={f.onSubmit} noValidate className="max-w-lg space-y-4"><FormProblem>{f.problem?.message}</FormProblem><div className="grid gap-4 sm:grid-cols-2"><FormField label="Their name" name="name" autoComplete="off" error={f.errors.name} /><FormField label="Their email" name="email" type="email" autoComplete="off" error={f.errors.email} /><FormField label="First day" name="from" type="date" defaultValue={today} error={f.errors.from} /><FormField label="Last day" name="until" type="date" min={today} error={f.errors.until && (f.errors.until.includes('before') ? f.errors.until : 'Choose a day')} /></div><SubmitButton busy={f.busy}>Save</SubmitButton></form>}
    </section>
  );
}
function Ai() {
  const { data, mutate: save } = useSettings(), may = useCan('team'), { data: me } = useMe(), max = me?.workspace.plan.limits.ai ?? 0;
  if (!data || !may || (!max && !data.aiEnabled)) return null;
  const set = async (body: { aiEnabled?: boolean; aiSigners?: boolean }, said: string) => { try { await save(await api('/admin/settings', json(body, 'PATCH')), { revalidate: false }); toast(said); } catch (e) { toast.error(errorMessage(e)); } };
  return (
    <section className={box}>
      <div className="flex flex-wrap items-start justify-between gap-4"><div className="max-w-lg"><h2 className="text-xl">AI for the whole team</h2><p className="mt-1 text-sm text-muted-foreground">It can sum up a document, answer questions about it, suggest fields, read contract dates and compare a contract with your rules. A document goes to Anthropic, who makes the AI, only when someone asks for one of these. Nothing changes in a document until a person accepts it.</p></div>{(data.aiAvailable || data.aiEnabled) && <Switch checked={data.aiEnabled} onChange={(e) => void set({ aiEnabled: e.target.checked }, e.target.checked ? 'AI is on for your team.' : 'AI is off. Nothing is sent to it any more.')}>Use AI</Switch>}</div>
      {data.aiAvailable && data.aiEnabled && <div className="flex flex-wrap items-start justify-between gap-4"><div className="max-w-lg"><h3 className="text-base font-medium">For signers too</h3><p className="mt-1 text-sm text-muted-foreground">People you send documents to can get a plain summary and ask questions about them. Each answer shows the words it comes from. This uses your team’s requests, at most 15 questions for each signer.</p></div><Switch checked={data.aiSigners} onChange={(e) => void set({ aiSigners: e.target.checked }, e.target.checked ? 'Signers can ask questions now.' : 'Signers can no longer ask the AI.')}>Let signers ask</Switch></div>}
      <p className="text-sm text-muted-foreground">{data.aiAvailable ? `Your plan includes ${max} requests a month.` : 'AI is not set up on this server yet. Whoever runs it adds the key.'}</p>
    </section>
  );
}
function DeleteAccount({ me }: { me: UserDto }) {
  const [open, setOpen] = useState(false), f = useZodForm(closeBody, async (body) => { await api('/me/delete', json(body)); await mutate('/me'); setOpen(false); });
  if (me.deleteAt) return <section className={box}><div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-xl">Your account will be deleted</h2><p className="mt-1 text-sm text-muted-foreground">On {shortDate(me.deleteAt)}, with everything only you own.</p></div><Button onClick={async () => { try { await api('/me/keep', json()); await mutate('/me'); toast('Your account stays.'); } catch (e) { toast.error(errorMessage(e)); } }}>Keep my account</Button></div></section>;
  return (
    <section className={box}>
      <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-xl">Delete your account</h2><p className="mt-1 max-w-lg text-sm text-muted-foreground">Your account and the workspaces only you use are deleted after 14 days. Copies that other people received stay with them.</p></div>{!open && <Button variant="outline" onClick={() => setOpen(true)}>Delete account</Button>}</div>
      {open && <form onSubmit={f.onSubmit} noValidate className="max-w-sm animate-enter space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Type your email address" name="confirm" type="email" autoComplete="off" error={f.errors.confirm} /><FormField label="Password" name="password" type="password" autoComplete="current-password" error={f.errors.password} /><SubmitButton busy={f.busy} variant="dark">Delete in 14 days</SubmitButton><Button type="button" variant="ghost" className="w-full" onClick={() => setOpen(false)}>Keep my account</Button></form>}
    </section>
  );
}
