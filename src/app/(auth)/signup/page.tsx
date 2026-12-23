'use client';
import { APP_NAME, TRIAL_DAYS, signupBody } from '@/shared';
import Link from 'next/link';
import { useState } from 'react';
import { CheckInbox } from '@/components/check-inbox';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { api } from '@/lib/api';

export default function SignupPage() {
  const [sentTo, setSentTo] = useState('');
  const f = useZodForm(signupBody, async (body) => { await api('/auth/signup', { method: 'POST', body }); setSentTo(body.email); });
  if (sentTo) return <CheckInbox email={sentTo} />;
  return (
    <form onSubmit={f.onSubmit} noValidate className="space-y-5">
      <title>{`Create your account | ${APP_NAME}`}</title>
      <div className="space-y-2"><h1 className="text-3xl">Create your account</h1><p className="text-muted-foreground">{TRIAL_DAYS} days with every Business feature. No card needed.</p></div>
      <FormProblem>{f.problem?.message}</FormProblem>
      <FormField label="Name" name="name" autoComplete="name" error={f.errors.name} />
      <FormField label="Email" name="email" type="email" autoComplete="email" error={f.errors.email} />
      <FormField label="Password" name="password" type="password" autoComplete="new-password" error={f.errors.password} hint="At least 10 characters" />
      <SubmitButton busy={f.busy}>Create account</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">By continuing you accept the <Link className="underline" href="/terms">terms</Link> and <Link className="underline" href="/privacy">privacy policy</Link>.</p>
      <p className="text-center text-sm">Already have an account? <Link className="font-medium underline" href="/login">Log in</Link></p>
    </form>
  );
}
