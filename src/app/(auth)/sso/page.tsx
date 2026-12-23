'use client';
import { APP_NAME } from '@/shared';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, errorMessage, json } from '@/lib/api';

/** The identity provider sends people back here with a code that works once, or with the reason it did not work. */
export default function SsoPage() {
  const [problem, setProblem] = useState(''), done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const hash = new URLSearchParams(window.location.hash.slice(1)), code = hash.get('code');
    window.history.replaceState(null, '', '/sso');
    if (!code) return setProblem(hash.get('error')?.slice(0, 300) || 'This page only works right after you log in at your provider.');
    api('/auth/sso/finish', json({ code })).then(() => window.location.replace('/dashboard'), (e) => setProblem(errorMessage(e)));
  }, []);
  return <div role={problem ? 'alert' : 'status'} className="space-y-5"><title>{`Single sign on | ${APP_NAME}`}</title><h1 className="text-3xl">{problem ? 'You are not logged in' : 'Logging you in'}</h1><p className="text-muted-foreground">{problem || 'This takes a second.'}</p>{problem && <Button asChild size="lg" className="w-full"><Link href="/login">Back to login</Link></Button>}</div>;
}
