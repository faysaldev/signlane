'use client';
import { type EnvelopeDetailDto, LANGUAGES, type RecipientDto } from '@/shared';
import { CalendarBlankIcon, EyeIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { FormField, FormProblem } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { api, errorMessage, json } from '@/lib/api';
import { pages, plural } from '@/lib/format';
import { refreshEnvelopes } from '@/lib/hooks';
import { bySteps, calledIn, PersonAvatar, ROLE } from './people';
import { useFeature } from '@/components/app/parts';
import { useEmbedded } from '@/lib/embed-context';
import { WAY } from './person-more';
import { PreviewDialog } from './preview';
import { TemplateSettings } from './template';
import type { DraftState } from './use-draft';

const extras = (r: RecipientDto) => [r.delivery !== 'EMAIL' && `${WAY[r.delivery]} to ${r.phone}`, r.emailCode && 'Email code', r.smsCode && 'Text message code', r.idCheck && 'ID check', r.language !== 'en' && LANGUAGES[r.language]].filter(Boolean).join(', ');
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
export function ReviewStep({ env, d, onChange, go, busy: moving }: { env: EnvelopeDetailDto; d: DraftState; onChange: (e: EnvelopeDetailDto) => void; go: (s: 'People' | 'Fields') => Promise<void>; busy: boolean }) {
  const embedded = useEmbedded(), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const [later, setLater] = useState(false), [at, setAt] = useState('');
  const fields = (id: string) => env.documents.reduce((n, x) => n + (x.fieldCounts[id] ?? 0), 0);
  async function send() {
    if (Object.keys(d.errors).length) return;
    if (later && !at) return setProblem('Choose when to send it.');
    setBusy(true); setProblem('');
    try {
      await d.flush();
      const next = await api<EnvelopeDetailDto>(`/envelopes/${env.id}/send`, json({ revision: d.revision.current, sendAt: later ? new Date(at).toISOString() : null, undo: !later && !embedded }));
      void refreshEnvelopes(); onChange(next);
    } catch (e) { setProblem(errorMessage(e)); setBusy(false); }
  }
  const reminders = useFeature('reminders'), [preview, setPreview] = useState(false);
  async function show() { setBusy(true); try { await d.flush(); setPreview(true); } catch (e) { setProblem(errorMessage(e)); } setBusy(false); }
  const steps = bySteps(env.recipients);
  return (
    <div className="space-y-8">
      {d.template && <TemplateSettings d={d} />}
      <section className="space-y-4">
        <div className="flex items-center justify-between"><h2 className="text-2xl">Who gets it</h2><div className="flex gap-1">{!embedded && <Button variant="outline" size="sm" disabled={busy || moving} onClick={() => void show()}><EyeIcon />Preview</Button>}<Button variant="ghost" size="sm" onClick={() => void go('People')}>Edit people</Button></div></div>
        <ol className="space-y-3">{steps.map((group, i) => (
          <li key={i} className="rounded-card border bg-tile p-4">{steps.length > 1 && <p className="mb-3 text-sm text-muted-foreground">Step {i + 1}</p>}
            <ul className="space-y-3">{group.map((r) => <li key={r.id} className="flex items-center gap-3"><PersonAvatar name={calledIn(r)} position={r.position} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{calledIn(r)}</p><p className="truncate text-xs text-muted-foreground">{r.witnessForId ? 'Named by the signer while signing' : r.groupId ? 'Group' : r.email || (r.inPerson ? 'Signs on your device' : '')}</p>{extras(r) && <p className="text-xs text-muted-foreground">{extras(r)}</p>}</div><p className="text-right text-xs text-muted-foreground">{r.witnessForId ? 'Witness' : ROLE[r.role].label}{r.role === 'SIGNER' && <span className="block">{moving ? '\u00a0' : plural(fields(r.id), 'field')}</span>}{r.emailCode && <span className="block">Email code</span>}{r.inPerson && <span className="block">In person</span>}{r.condition && <span className="block">Only for some answers</span>}{r.delayHours > 0 && <span className="block">{r.delayHours % 24 ? `${plural(r.delayHours, 'hour')} later` : `${plural(r.delayHours / 24, 'day')} later`}</span>}</p></li>)}</ul></li>
        ))}</ol>
        <p className="text-sm text-muted-foreground">{env.documents.map((x) => `${x.name} (${pages(x.pageCount)}${x.mustAccept ? ', has to be accepted' : ''})`).join(', ')}</p>
      </section>
      <section className="space-y-4">
        <h2 className="text-2xl">Message</h2>
        <FormField label="Subject" value={d.draft.title} maxLength={200} onChange={(e) => d.set({ title: e.target.value })} error={d.errors.title} />
        <div className="space-y-2"><Label htmlFor="message">Message (optional)</Label><textarea id="message" rows={4} maxLength={1000} value={d.draft.message} onChange={(e) => d.set({ message: e.target.value })} placeholder="Say what this is about and when you need it" className="w-full rounded-lg border border-input px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Expires after (days)" type="number" min={1} max={365} value={d.draft.expiryDays || ''} onChange={(e) => d.set({ expiryDays: Number(e.target.value) })} error={d.errors.expiryDays} />
          {reminders && <div className="space-y-2"><Label htmlFor="remind">Reminders</Label><select id="remind" value={d.draft.reminderDays ?? 0} onChange={(e) => d.set({ reminderDays: Number(e.target.value) || null })} className="h-11 w-full rounded-lg border border-input bg-panel px-2.5 text-sm shadow-xs"><option value={0}>None</option>{[1, 2, 3, 5, 7, 14, 30].map((n) => <option key={n} value={n}>{n === 1 ? 'Every day' : `Every ${n} days`}</option>)}</select></div>}
        </div>
      </section>
      {!d.template && <section className="space-y-4 rounded-card border bg-tile p-5">
        <FormProblem>{problem}</FormProblem>
        <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={later} onChange={(e) => setLater(e.target.checked)} className="size-4 accent-[#5c8514]" />Send at a later time</label>
        {later && <div className="max-w-xs"><FormField label="Send on" type="datetime-local" min={local(new Date(Date.now() + 120_000))} value={at} onChange={(e) => setAt(e.target.value)} /></div>}
        <Button size="lg" className="w-full" disabled={busy || moving} onClick={send}>{later ? <CalendarBlankIcon /> : <PaperPlaneTiltIcon />}{busy ? 'One moment' : later ? 'Schedule' : 'Send now'}</Button>
      </section>}
      <PreviewDialog env={env} open={preview} onClose={() => setPreview(false)} />
    </div>
  );
}
