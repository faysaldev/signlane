'use client';
import { APP_NAME, resetPasswordBody } from '@/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { BrokenLink, useLinkToken } from '@/components/broken-link';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { api } from '@/lib/api';
export default function ResetPasswordPage() {
  const router = useRouter(), token = useLinkToken();
  const f = useZodForm(resetPasswordBody, async (body) => {
    await api('/auth/reset-password', { method: 'POST', body });
    toast('Password changed. You can log in now.');
    router.replace('/login');
  }, () => ({ token: token ?? '' }));
  if (token === null) return <><title>{`Choose a new password | ${APP_NAME}`}</title><BrokenLink title="This link is not complete" href="/forgot-password" action="Get a new link">Open the link in the email again, or ask for a new one. A link works for 1 hour.</BrokenLink></>;
  return (
    <form onSubmit={f.onSubmit} noValidate className="space-y-5">
      <title>{`Choose a new password | ${APP_NAME}`}</title>
      <div className="space-y-2"><h1 className="text-3xl">Choose a new password</h1><p className="text-muted-foreground">This logs you out on every device.</p></div>
      <FormProblem>{f.problem?.message ?? f.errors.token}</FormProblem>
      {f.problem?.code === 'LINK_EXPIRED' && <p className="text-sm"><Link className="font-medium underline" href="/forgot-password">Get a new link</Link></p>}
      <FormField label="New password" name="password" type="password" autoComplete="new-password" error={f.errors.password} hint="At least 10 characters" />
      <SubmitButton busy={f.busy}>Change password</SubmitButton>
    </form>
  );
}
