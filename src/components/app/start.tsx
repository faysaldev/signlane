'use client';
import type { DocumentDetailDto, StartDto } from '@/shared';
import { CheckIcon, XIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { Button } from '@/components/ui/button';
import { api, errorMessage, json } from '@/lib/api';
import { refreshDocuments, useMe } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { useCan } from './parts';
import { useSendNew } from './upload';

/** What to do first. It goes away when everything is done or when the person puts it away. */
function useStart() {
  const { data: me } = useMe(), { prefs } = usePrefs(), send = useCan('send'), on = !!me && send && !prefs.startHidden;
  return { me, on, ...useSWR<StartDto>(on ? '/me/start' : null, api) };
}
/** Whether the size of the list is known, so nothing below it moves later. */
export const useStartReady = () => { const s = useStart(); return !!s.me && (!s.on || !!s.data || !!s.error); };
export function FirstSteps() {
  const { me, on, data } = useStart(), { save } = usePrefs(), router = useRouter(), sendNew = useSendNew(), [busy, setBusy] = useState(false);
  if (!me || !on || !data) return null;
  async function sample() { setBusy(true); try { const d = await api<DocumentDetailDto>('/documents/sample', json()); void refreshDocuments(); router.push(`/documents/${d.id}`); } catch (e) { toast.error(errorMessage(e)); setBusy(false); } }
  const steps = [
    { key: 'signature', title: 'Save your signature', text: 'Draw, type or upload it once', go: <Link href="/signatures">Add</Link> },
    { key: 'document', title: 'Sign a sample document', text: 'See how it works without a file', go: <button disabled={busy} onClick={() => void sample()}>{busy ? 'One moment' : 'Try it'}</button> },
    { key: 'sent', title: 'Send something for signature', text: 'Choose a file and add people', go: <button onClick={sendNew}>Send</button> },
    { key: 'template', title: 'Make a template', text: 'Start from a ready made one', go: <Link href="/templates">Choose</Link> },
    { key: 'team', title: 'Invite your team', text: 'Share templates and folders', go: <Link href="/team">Invite</Link>, can: me.workspace.can.includes('team') },
  ].filter((s) => s.can !== false) as { key: keyof StartDto; title: string; text: string; go: React.ReactElement }[];
  const done = steps.filter((s) => data[s.key]).length;
  if (done === steps.length) return null;
  return (
    <section aria-label="First steps" className="rounded-card border bg-tile p-4 sm:p-5">
      <div className="flex items-center gap-3"><h2 className="flex-1 text-xl">First steps</h2><span className="text-sm tabular-nums text-muted-foreground">{done} of {steps.length} done</span><button aria-label="Hide first steps" onClick={() => void save({ startHidden: true })} className="rounded-lg p-2 text-menu hover:bg-well"><XIcon size={16} /></button></div>
      <ol className="mt-3 grid gap-x-8 lg:grid-cols-2">{steps.map((s) => { const ok = data[s.key]; return (
        <li key={s.key} className="flex min-h-14 items-center gap-3 text-sm"><span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full border', ok ? 'border-transparent bg-primary text-primary-foreground' : 'border-line')}>{ok && <CheckIcon size={13} weight="bold" aria-label="Done" />}</span>
          <span className="min-w-0 flex-1"><span className={cn('block font-medium', ok && 'text-muted-foreground')}>{s.title}</span><span className="block text-xs text-muted-foreground">{s.text}</span></span>{!ok && <Button asChild size="sm" variant="outline">{s.go}</Button>}</li>); })}</ol>
    </section>
  );
}
