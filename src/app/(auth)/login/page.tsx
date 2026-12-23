'use client';
import { APP_NAME, codeBody, loginBody, ssoStartBody } from '@/shared';
import { FingerprintIcon } from '@phosphor-icons/react';
import { browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSWRConfig } from 'swr';
import { CheckInbox } from '@/components/check-inbox';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { api, ApiError, errorMessage, json } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const [step, setStep] = useState<'login' | 'code' | 'sso'>('login');
  const [unverified, setUnverified] = useState('');
  const enter = async () => {
    await mutate(() => true, undefined, { revalidate: false }); // forget anything cached for a previous user
    const next = new URLSearchParams(location.search).get('next');
    // Only paths inside this site, never "//other-site".
    router.replace(next && /^\/(?![/\\])/.test(next) ? next : '/dashboard');
  };
  const login = useZodForm(loginBody, async (body) => {
    try {
      const r = await api<{ twoFactorRequired: boolean }>('/auth/login', { method: 'POST', body });
      if (r.twoFactorRequired) setStep('code'); else await enter();
    } catch (e) { if (e instanceof ApiError && e.code === 'EMAIL_NOT_VERIFIED') setUnverified(body.email); else throw e; }
  });
  const code = useZodForm(codeBody, async (body) => {
    try { await api('/auth/login/two-factor', { method: 'POST', body }); await enter(); }
    catch (e) { if (e instanceof ApiError && e.code === 'LOGIN_EXPIRED') setStep('login'); throw e; }
  });
  const sso = useZodForm(ssoStartBody, async (body) => { window.location.assign((await api<{ url: string }>('/auth/sso/start', json(body))).url); });
  // Known only in the browser, so the button appears after the first paint without moving anything.
  const [passkeys, setPasskeys] = useState(false), [keyBusy, setKeyBusy] = useState(false), [keyProblem, setKeyProblem] = useState('');
  useEffect(() => setPasskeys(browserSupportsWebAuthn()), []);
  const withKey = async () => {
    setKeyBusy(true); setKeyProblem('');
    try {
      const { challengeId, options } = await api<{ challengeId: string; options: Parameters<typeof startAuthentication>[0]['optionsJSON'] }>('/auth/passkey/options', json());
      await api('/auth/passkey', json({ challengeId, response: await startAuthentication({ optionsJSON: options }) })); await enter();
    } catch (e) { setKeyProblem(e instanceof ApiError ? errorMessage(e) : 'Your device did not confirm it. Try again, or use your password.'); }
    setKeyBusy(false);
  };
  if (unverified) return <CheckInbox email={unverified} />;
  if (step === 'code') return (
    <form key="code" onSubmit={code.onSubmit} noValidate className="animate-enter space-y-5">
      <title>{`Two factor login | ${APP_NAME}`}</title>
      <div className="space-y-2"><h1 className="text-3xl">Enter your code</h1><p className="text-muted-foreground">Use the 6 digit code from your authenticator app, or one of your recovery codes.</p></div>
      <FormProblem>{code.problem?.message}</FormProblem>
      <FormField label="Code" name="code" autoComplete="one-time-code" autoFocus error={code.errors.code} />
      <SubmitButton busy={code.busy}>Log in</SubmitButton>
    </form>
  );
  if (step === 'sso') return (
    <form key="sso" onSubmit={sso.onSubmit} noValidate className="animate-enter space-y-5">
      <title>{`Single sign on | ${APP_NAME}`}</title>
      <div className="space-y-2"><h1 className="text-3xl">Single sign on</h1><p className="text-muted-foreground">Enter your work email. We take you to the login page of your company.</p></div>
      <FormProblem>{sso.problem?.message}</FormProblem>
      <FormField label="Work email" name="email" type="email" autoComplete="email" autoFocus error={sso.errors.email} />
      <SubmitButton busy={sso.busy}>Continue</SubmitButton>
      <Button type="button" variant="ghost" className="w-full" onClick={() => setStep('login')}>Use a password instead</Button>
    </form>
  );
  return (
    <form key="login" onSubmit={login.onSubmit} noValidate className="space-y-5">
      <title>{`Log in | ${APP_NAME}`}</title>
      <div className="space-y-2"><h1 className="text-3xl">Welcome back</h1><p className="text-muted-foreground">Log in to your documents.</p></div>
      <FormProblem>{login.problem?.message ?? (keyProblem || undefined)}</FormProblem>
      <FormField label="Email" name="email" type="email" autoComplete="email" error={login.errors.email} />
      <FormField label="Password" name="password" type="password" autoComplete="current-password" error={login.errors.password} />
      <SubmitButton busy={login.busy}>Log in</SubmitButton>
      <Button type="button" variant="outline" size="lg" className="w-full" disabled={!passkeys || keyBusy} onClick={() => void withKey()}><FingerprintIcon />{keyBusy ? 'One moment' : 'Use Face ID or fingerprint'}</Button>
      <Button type="button" variant="outline" size="lg" className="w-full" onClick={() => setStep('sso')}>Use single sign on</Button>
      <div className="flex justify-between text-sm"><Link className="underline" href="/forgot-password">Forgot password?</Link><Link className="font-medium underline" href="/signup">Create account</Link></div>
    </form>
  );
}
