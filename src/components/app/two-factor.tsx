'use client';
import { codeBody, disableTwoFactorBody } from '@/shared';
import QRCode from 'qrcode';
import { useState } from 'react';
import { toast } from 'sonner';
import { mutate } from 'swr';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';
import { box } from './parts';

/** The recovery codes appear once, so whoever passes `done` waits for it before moving on. */
export function TwoFactor({ on, done }: { on: boolean; done?: () => void }) {
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [turningOff, setTurningOff] = useState(false);
  const enable = useZodForm(codeBody, async (body) => { const r = await api<{ recoveryCodes: string[] }>('/me/two-factor/enable', { method: 'POST', body }); setCodes(r.recoveryCodes); setSetup(null); if (!done) void mutate('/me'); });
  const disable = useZodForm(disableTwoFactorBody, async (body) => { await api('/me/two-factor/disable', { method: 'POST', body }); setTurningOff(false); setCodes(null); void mutate('/me'); toast('Two factor login is off.'); });
  return (
    <section className={box}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h2 className="text-xl">Two factor login</h2><p className="mt-1 max-w-md text-sm text-muted-foreground">Ask for a code from your phone as well as your password.</p></div>
        {on ? <Button variant="outline" onClick={() => setTurningOff(!turningOff)}>Turn off</Button> : !setup && !codes && <Button variant="dark" onClick={async () => {
          try { const r = await api<{ secret: string; uri: string }>('/me/two-factor/setup', { method: 'POST', body: {} }); setSetup({ secret: r.secret, qr: await QRCode.toDataURL(r.uri, { margin: 1, width: 200 }) }); } catch (e) { toast.error(errorMessage(e)); }
        }}>Turn on</Button>}
      </div>
      {setup && (
        <form onSubmit={enable.onSubmit} noValidate className="flex animate-enter flex-wrap gap-6">
          <img src={setup.qr} alt="QR code for your authenticator app" className="size-44 rounded-2xl paper bg-white p-2" />
          <div className="max-w-sm flex-1 space-y-4"><p className="text-sm">Scan this with an authenticator app, or type this key: <code className="break-all font-mono text-xs">{setup.secret}</code></p><FormProblem>{enable.problem?.message}</FormProblem><FormField label="6 digit code" name="code" inputMode="numeric" autoComplete="one-time-code" error={enable.errors.code} /><SubmitButton busy={enable.busy}>Confirm</SubmitButton></div>
        </form>
      )}
      {codes && <div className="animate-enter space-y-3 rounded-2xl bg-panel p-5"><p className="font-medium">Save these recovery codes</p><p className="text-sm text-muted-foreground">Each one logs you in once if you lose your phone. We cannot show them again.</p><ul className="grid grid-cols-1 gap-2 font-mono text-sm sm:grid-cols-2">{codes.map((c) => <li key={c}>{c}</li>)}</ul><Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(codes.join('\n')).then(() => toast('Codes copied.'), () => toast.error('Copying was blocked. Select the codes and copy them.'))}>Copy codes</Button>{done && <Button size="sm" className="ml-2" onClick={done}>I saved them, continue</Button>}</div>}
      {on && turningOff && <form onSubmit={disable.onSubmit} noValidate className="max-w-sm animate-enter space-y-4"><FormProblem>{disable.problem?.message}</FormProblem><FormField label="Password" name="password" type="password" autoComplete="current-password" error={disable.errors.password} /><FormField label="Code" name="code" autoComplete="one-time-code" error={disable.errors.code} /><SubmitButton busy={disable.busy} variant="dark">Turn off two factor login</SubmitButton></form>}
    </section>
  );
}
