'use client';
import { type ComponentProps, type FormEvent, type ReactNode, useId, useState } from 'react';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, errorMessage } from '@/lib/api';
import { useT } from '@/lib/lang';

export function FormField({ label, error, hint, ...props }: ComponentProps<'input'> & { label: string; error?: string; hint?: string }) {
  const id = useId(), t = useT();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{t(label)}</Label>
      <Input id={id} aria-invalid={!!error} aria-describedby={error || hint ? `${id}-note` : undefined} {...props} />
      {(error || hint) && <p id={`${id}-note`} className={error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{t((error ?? hint)!)}</p>}
    </div>
  );
}
/** Checks input with the same Zod schema the server uses, then submits. */
export function useZodForm<S extends z.ZodType>(schema: S, submit: (data: z.output<S>) => Promise<void>, extra: () => Record<string, unknown> = () => ({})) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setProblem(null); setErrors({});
    const parsed = schema.safeParse({ ...Object.fromEntries(new FormData(e.currentTarget)), ...extra() });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const i of parsed.error.issues) next[i.path.join('.')] ??= i.message;
      return setErrors(next);
    }
    setBusy(true);
    try { await submit(parsed.data); }
    catch (err) { setProblem(err instanceof ApiError ? err : new ApiError(0, 'UNKNOWN', errorMessage(err))); }
    finally { setBusy(false); }
  }
  return { errors, problem, busy, onSubmit };
}
export function FormProblem({ children }: { children?: ReactNode }) { const t = useT(); return children ? <div role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-destructive">{typeof children === 'string' ? t(children) : children}</div> : null; }
export function SubmitButton({ busy, children, variant }: { busy: boolean; children: ReactNode; variant?: 'default' | 'dark' }) { const t = useT(); return <Button type="submit" size="lg" variant={variant} className="w-full" disabled={busy}>{busy ? t('One moment') : typeof children === 'string' ? t(children) : children}</Button>; }
