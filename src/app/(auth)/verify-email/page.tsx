'use client';
import { APP_NAME } from '@/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Folder } from '@/components/art/folder';
import { BrokenLink, useLinkToken } from '@/components/broken-link';
import { FormProblem } from '@/components/form';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';
/** Needs a click, because mail scanners open links and would use up the token. */
export default function VerifyEmailPage() {
  const [state, setState] = useState<'ready' | 'busy' | 'done'>('ready');
  const [problem, setProblem] = useState(''), token = useLinkToken();
  if (token === null && state !== 'done') return <><title>{`Confirm your email | ${APP_NAME}`}</title><BrokenLink title="This link is not complete" href="/login" action="Go to log in">Open the link in the email again. If it no longer works, log in and we offer to send a new one. A link works for 24 hours.</BrokenLink></>;
  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <title>{`Confirm your email | ${APP_NAME}`}</title>
      <Folder tone={state === 'done' ? 'teal' : 'blue'} />
      {state === 'done' ? (
        <><h1 className="text-3xl">You are all set</h1><p className="text-muted-foreground">Your email address is confirmed.</p><Button asChild size="lg" className="w-full"><Link href="/login">Log in</Link></Button></>
      ) : (
        <><h1 className="text-3xl">Confirm your email</h1><FormProblem>{problem}</FormProblem>
          <Button size="lg" className="w-full" disabled={state === 'busy'} onClick={async () => {
            setState('busy'); setProblem('');
            try { await api('/auth/verify-email', { method: 'POST', body: { token: token } }); setState('done'); }
            catch (e) { setProblem(errorMessage(e)); setState('ready'); }
          }}>Confirm email</Button>
          {problem && <Link className="text-sm underline" href="/login">Log in to get a new link</Link>}</>
      )}
    </div>
  );
}
