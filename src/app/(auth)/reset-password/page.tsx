'use client';
import { resetPasswordBody } from '@/shared';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { api } from '@/lib/api';
export default function ResetPasswordPage() {
  const router = useRouter();
  const f = useZodForm(resetPasswordBody, async (body) => {
    await api('/auth/reset-password', { method: 'POST', body });
    toast('Password changed. You can log in now.');
    router.replace('/login');
  }, () => ({ token: new URLSearchParams(location.hash.slice(1)).get('token') ?? '' }));
  return (
    <form onSubmit={f.onSubmit} noValidate className="space-y-5">
      <title>Choose a new password</title>
      <div className="space-y-2"><h1 className="text-3xl">Choose a new password</h1><p className="text-muted-foreground">This logs you out on every device.</p></div>
      <FormProblem>{f.problem?.message ?? f.errors.token}</FormProblem>
      <FormField label="New password" name="password" type="password" autoComplete="new-password" error={f.errors.password} hint="At least 10 characters" />
      <SubmitButton busy={f.busy}>Change password</SubmitButton>
    </form>
  );
}
