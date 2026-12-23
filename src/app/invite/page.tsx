'use client';
import { type InviteViewDto, ROLES, type UserDto } from '@/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Folder } from '@/components/art/folder';
import { FormProblem } from '@/components/form';
import { Button } from '@/components/ui/button';
import { api, ApiError, errorMessage, json } from '@/lib/api';

const KEY = 'invite';
/** The token is after the # so it never reaches a server log. It is kept in this tab while the person logs in. */
export default function InvitePage() {
  const [token, setToken] = useState(''), [invite, setInvite] = useState<InviteViewDto>(), [me, setMe] = useState<UserDto | null>(), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = new URLSearchParams(location.hash.slice(1)).get('token') ?? sessionStorage.getItem(KEY) ?? '';
    if (t) { sessionStorage.setItem(KEY, t); history.replaceState(window.history.state, '', '/invite'); }
    setToken(t);
    if (!t) return setProblem('Open the link in your invitation email. If you cannot find it, ask the person who invited you to send a new one. An invitation works for 7 days.');
    void (async () => {
      try { setInvite(await api<InviteViewDto>('/invites/view', json({ token: t }))); } catch (e) { setProblem(e instanceof ApiError && e.status === 400 ? 'This link is not complete. Open it from the email again.' : errorMessage(e)); return; }
      try { setMe(await api<UserDto>('/me')); } catch { setMe(null); }
    })();
  }, []);
  async function accept() {
    setBusy(true); setProblem('');
    try { await api('/invites/accept', json({ token })); sessionStorage.removeItem(KEY); window.location.assign('/dashboard'); } catch (e) { setProblem(errorMessage(e)); setBusy(false); }
  }
  if (!invite) return <div className="flex flex-col items-center gap-5 text-center"><Folder tone="blue" />{problem ? <><h1 className="text-3xl">This invitation cannot be used</h1><p className="text-muted-foreground">{problem}</p><Button asChild variant="outline"><Link href="/">Go to the start page</Link></Button></> : <p role="status">Opening your invitation</p>}</div>;
  const right = me?.email === invite.email;
  return (
    <div className="flex flex-col items-center gap-5 text-center"><Folder tone="teal" /><h1 className="text-3xl">Join {invite.workspace}</h1>
      <p className="text-muted-foreground">{invite.invitedBy} invited <strong className="break-all font-medium text-foreground">{invite.email}</strong> as {ROLES[invite.role].name.toLowerCase()}. {ROLES[invite.role].about}.</p><FormProblem>{problem}</FormProblem>
      {right ? <Button size="lg" className="w-full" disabled={busy} onClick={() => void accept()}>{busy ? 'One moment' : 'Join the team'}</Button>
        : me === undefined ? null : me ? <><p className="text-sm">You are logged in as <span className="break-all">{me.email}</span>, which is a different address.</p><Button size="lg" className="w-full" disabled={busy} onClick={async () => { setBusy(true); try { await api('/auth/logout', json()); } catch { /* the login page sorts it out */ } window.location.assign('/login?next=/invite'); }}>Log in with the other address</Button></>
        : <><Button asChild size="lg" className="w-full"><Link href="/login?next=/invite">Log in to join</Link></Button><p className="text-sm text-muted-foreground">New here? <Link className="font-medium text-foreground underline" href="/signup">Create an account</Link> with this address, then open the link in the email again.</p></>}
    </div>
  );
}
