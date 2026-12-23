'use client';
import { APP_NAME, emailBody } from '@/shared';
import Link from 'next/link';
import { useState } from 'react';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { api } from '@/lib/api';
export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const f = useZodForm(emailBody, async (body) => { await api('/auth/forgot-password', { method: 'POST', body }); setSent(true); });
  if (sent) return <div className="space-y-4 text-center"><h1 className="text-3xl">Check your inbox</h1><p className="text-muted-foreground">If that address has an account, a reset link is on its way. It works for 1 hour. If you do not see it, look in your spam folder.</p><Link className="text-sm underline" href="/login">Back to log in</Link></div>;
  return (
    <form onSubmit={f.onSubmit} noValidate className="space-y-5">
      <title>{`Reset password | ${APP_NAME}`}</title>
      <div className="space-y-2"><h1 className="text-3xl">Reset your password</h1><p className="text-muted-foreground">We will email you a link.</p></div>
      <FormProblem>{f.problem?.message}</FormProblem>
      <FormField label="Email" name="email" type="email" autoComplete="email" error={f.errors.email} />
      <SubmitButton busy={f.busy}>Send reset link</SubmitButton>
      <p className="text-center text-sm"><Link className="underline" href="/login">Back to log in</Link></p>
    </form>
  );
}
