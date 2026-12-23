'use client';
import { APP_NAME, LINKED_APPS, useLinkCodeBody, type UserDto } from '@/shared';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Logo } from '@/components/logo';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { api, ApiError, errorMessage, json, setEmbedSession } from '@/lib/api';
import { office, type OfficeApi } from './office';

type App = 'OUTLOOK' | 'WORD';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, write = (k: string, v: string | null) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* storage can be switched off; then the code is asked each time */ } };
/** The side panel in Outlook and Word: loads Office, connects the account, then shows what the app can do. */
export function AddinFrame({ app, children }: { app: App; children: (o: OfficeApi, me: UserDto) => ReactNode }) {
  const [o, setOffice] = useState<OfficeApi | null>(null), [me, setMe] = useState<UserDto | null>(), [problem, setProblem] = useState(''), key = `addin:${app}`;
  const enter = useCallback(async () => {
    const token = read(key);
    if (!token) return setMe(null);
    setEmbedSession(token);
    try { setMe(await api<UserDto>('/me')); setProblem(''); } catch (e) { if (e instanceof ApiError && e.status === 401) { write(key, null); setMe(null); } else setProblem(errorMessage(e)); }
  }, [key]);
  useEffect(() => { office().then(setOffice, () => setProblem(`Open this inside ${LINKED_APPS[app]}.`)); void enter(); }, [app, enter]);
  const f = useZodForm(useLinkCodeBody, async (body) => { const { token } = await api<{ token: string }>('/app-logins/use', json(body)); write(key, token); await enter(); }, () => ({ app }));
  const leave = async () => { await api('/app-logins/end', json()).catch(() => {}); write(key, null); setEmbedSession(null); setMe(null); };
  return <main id="main" className="flex min-h-dvh flex-col gap-6 bg-panel p-4"><title>{`${APP_NAME} for ${LINKED_APPS[app]}`}</title><header className="flex items-center justify-between"><Logo /></header>
    {problem ? <div role="alert" className="space-y-4 rounded-2xl bg-tile p-5 text-sm"><p>{problem}</p><Button variant="outline" onClick={() => location.reload()}>Try again</Button></div>
      : !o || me === undefined ? <div aria-label="Loading" role="status" className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-tile" />)}</div>
      : !me ? <div className="space-y-5"><div className="space-y-2"><h1 className="text-2xl">Connect your account</h1><p className="text-sm text-muted-foreground">In {APP_NAME}, open Settings, then Devices and apps, and get a code for {LINKED_APPS[app]}.</p></div><form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Code" name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12} error={f.errors.code} /><SubmitButton busy={f.busy}>Connect</SubmitButton></form></div>
      : me.needs ? <p className="rounded-2xl bg-tile p-5 text-sm">Your team asks for one more step before you can go on. Open {APP_NAME} in your browser, then come back here.</p>
      : children(o, me)}
    {me && <footer className="mt-auto flex items-center justify-between gap-3 border-t pt-3 text-xs text-muted-foreground"><span className="min-w-0 truncate">{me.workspace.name}, {me.email}</span><button className="shrink-0 rounded px-1 py-1.5 underline" onClick={() => void leave()}>Disconnect</button></footer>}</main>;
}
