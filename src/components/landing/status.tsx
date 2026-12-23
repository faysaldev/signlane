'use client';
import { useEffect, useState } from 'react';
import { StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';

type Check = { ok: boolean; ms: number; at: string } | null;
/** The website answered, or this page would not be here. The app is asked, together with its database. */
export function Status() {
  const [app, setApp] = useState<Check>(null), [round, setRound] = useState(0), [busy, setBusy] = useState(true);
  useEffect(() => {
    let on = true;
    const ask = async () => {
      setBusy(true);
      const began = performance.now(), ok = await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(10_000) }).then((r) => r.ok, () => false);
      if (on) { setApp({ ok, ms: Math.round(performance.now() - began), at: new Date().toLocaleTimeString('en-GB') }); setBusy(false); }
    };
    void ask(); const t = setInterval(() => void ask(), 30_000);
    return () => { on = false; clearInterval(t); };
  }, [round]);
  const rows = [['Website', 'The public pages', true], ['Accounts, documents and signing', app?.ok ? `Answered in ${app.ms} milliseconds` : app ? 'It did not answer. Please try again in a few minutes.' : 'Asking', app?.ok ?? null]] as const;
  return <div className="space-y-6 rounded-card bg-white p-6 shadow-soft sm:p-8">
    <p role="status" className="text-xl font-medium">{!app ? 'Checking' : app.ok ? 'Everything answers' : 'The app does not answer right now'}</p>
    <ul className="space-y-2">{rows.map(([name, text, ok]) => <li key={name} className="flex items-center justify-between gap-4 rounded-2xl bg-tile p-4"><span className="min-w-0"><span className="block font-medium">{name}</span><span className="block text-sm text-muted-foreground">{text}</span></span><StatusPill status={ok === null ? 'awaiting' : ok ? 'signed' : 'stopped'} label={ok === null ? 'Checking' : ok ? 'Works' : 'Problem'} /></li>)}</ul>
    <div className="flex items-center justify-between gap-4"><p className="text-sm text-muted-foreground">{app ? `Checked at ${app.at}` : '\u00a0'}</p><Button variant="outline" disabled={busy} onClick={() => setRound(round + 1)}>Check again</Button></div>
  </div>;
}
