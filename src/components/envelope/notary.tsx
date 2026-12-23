'use client';
import type { EnvelopeDetailDto, NotaryDto } from '@/shared';
import { ArrowsClockwiseIcon, DownloadSimpleIcon, SealCheckIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Confirm, SelectField, useCan, useFeature } from '@/components/app/parts';
import { useSettings } from '@/components/app/settings';
import { StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, errorMessage, json } from '@/lib/api';
import { shortDate } from '@/lib/format';

const PILL = { WAITING: ['awaiting', 'Meeting not held yet'], DONE: ['signed', 'Notarized'], FAILED: ['failed', 'Not notarized'], CANCELLED: ['stopped', 'Cancelled'] } as const;
/** Shown only when a notary service is connected, or when one was used before. */
export function Notary({ env, onChange }: { env: EnvelopeDetailDto; onChange: (e: EnvelopeDetailDto) => void }) {
  const on = useFeature('sms'), partner = useSettings().data?.partners.notary, may = useCan('send') && env.mine, able = !!partner && on && may && env.status === 'COMPLETED' && !env.test;
  const [asking, setAsking] = useState(false), [stopping, setStopping] = useState<NotaryDto | null>(null), [busy, setBusy] = useState(false);
  const signers = env.recipients.filter((r) => r.role === 'SIGNER' && r.status === 'COMPLETED' && r.email), [documentId, setDoc] = useState(env.documents[0]?.id ?? ''), [recipientId, setWho] = useState('');
  if (!able && !env.notary.length) return null;
  const act = async (fn: () => Promise<EnvelopeDetailDto>, done?: string) => { setBusy(true); try { onChange(await fn()); if (done) toast(done); setAsking(false); } catch (e) { toast.error(errorMessage(e)); } setBusy(false); };
  const path = `/envelopes/${env.id}/notary`;
  return <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl">Notary</h2>{able && signers.length > 0 && <Button variant="outline" size="sm" onClick={() => setAsking(true)}><SealCheckIcon />Ask a notary</Button>}</div>
    {env.notary.length ? <ul className="space-y-3">{env.notary.map((n) => <li key={n.id} className="flex flex-wrap items-center gap-3 rounded-card border bg-tile p-4"><div className="min-w-0 flex-1 basis-52"><p className="truncate text-sm font-medium">{n.document}</p><p className="break-words text-xs text-muted-foreground">{n.person} · {n.detail || `Asked ${shortDate(n.createdAt)}`}</p></div><StatusPill status={PILL[n.status][0]} label={PILL[n.status][1]} />
      {n.status === 'DONE' && <Button size="sm" aria-label={`Download the notarized copy of ${n.document}`} onClick={async () => { try { window.location.assign((await api<{ url: string }>(`${path}/${n.id}/file`)).url); } catch (e) { toast.error(errorMessage(e)); } }}><DownloadSimpleIcon />Notarized copy</Button>}
      {n.status === 'WAITING' && may && <><Button size="sm" variant="outline" disabled={busy} onClick={() => void act(() => api(`${path}/${n.id}/refresh`, json()))}><ArrowsClockwiseIcon />Check now</Button><Button size="sm" variant="ghost" onClick={() => setStopping(n)}>Cancel</Button></>}</li>)}</ul>
      : <p className="max-w-xl text-sm text-muted-foreground">A notary can confirm a signature in a video call. You get a second copy with their seal. The signed PDF here stays as it is.</p>}
    <Dialog open={asking} onOpenChange={setAsking}><DialogContent><DialogTitle>Ask a notary</DialogTitle><DialogDescription>{partner} gets this document and emails go to the signer with a link to the video call. It can cost money on your account there, and not every country accepts an online notary.</DialogDescription>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void act(() => api(path, json({ documentId, recipientId: recipientId || signers[0]!.id })), 'We emailed them the link to the notary.'); }}>{env.documents.length > 1 && <SelectField label="Document" value={documentId} onChange={(e) => setDoc(e.target.value)}>{env.documents.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</SelectField>}<SelectField label="Whose signature" value={recipientId || signers[0]?.id} onChange={(e) => setWho(e.target.value)}>{signers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</SelectField><Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? 'One moment' : `Send to ${partner}`}</Button></form></DialogContent></Dialog>
    <Confirm open={!!stopping} onClose={() => setStopping(null)} title="Cancel this meeting?" text={`${stopping?.person} can no longer meet the notary for it.`} yes="Cancel the meeting" act={async () => { onChange(await api(`${path}/${stopping!.id}/cancel`, json())); }} />
  </section>;
}
