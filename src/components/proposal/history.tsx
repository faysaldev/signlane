'use client';
import { PROPOSAL_EVENT, type ProposalDetailDto, type ProposalEventDto, type VersionDetailDto, type VersionDto } from '@/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { LoadError, Loading } from '@/components/app/parts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, errorMessage, json } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { ProposalView } from './view';

export function Versions({ p, restore }: { p: ProposalDetailDto; /** Missing while the proposal cannot be changed. */ restore?: (n: number) => Promise<void> }) {
  const { data, error, mutate } = useSWR<{ items: VersionDto[] }>([`/proposals/${p.id}/versions`, p.updatedAt], ([u]: [string]) => api(u), { keepPreviousData: true }), [at, setAt] = useState<number | null>(null);
  if (error && !data) return <LoadError error={error} retry={() => void mutate()} />;
  if (!data) return <Loading rows={3} />;
  return <><ol className="space-y-1">{data.items.map((v) => <li key={v.number}><button type="button" onClick={() => setAt(v.number)} className="w-full rounded-xl px-3 py-2.5 text-left text-sm transition-colors duration-200 hover:bg-segment"><span className="flex items-center justify-between gap-2"><span className="font-medium">Version {v.number}</span>{v.kind === 'SENT' && <span className="rounded-full bg-[#E4F7BF] px-2 py-0.5 text-xs text-[#304f04]">Sent</span>}</span><span className="block text-xs text-muted-foreground">{v.by}, {dateTime(v.createdAt)}</span></button></li>)}</ol>
    <VersionDialog id={p.id} number={at} close={() => setAt(null)} restore={restore} /></>;
}
function VersionDialog({ id, number, close, restore }: { id: string; number: number | null; close: () => void; restore?: (n: number) => Promise<void> }) {
  const { data: v, error } = useSWR<VersionDetailDto>(number ? `/proposals/${id}/versions/${number}` : null, api, { revalidateOnFocus: false }), [busy, setBusy] = useState(false);
  return <Dialog open={!!number} onOpenChange={(o) => !o && close()}><DialogContent className="flex max-h-[92dvh] flex-col sm:max-w-4xl"><DialogTitle>Version {number}</DialogTitle><DialogDescription>{v ? `${v.kind === 'SENT' ? 'Sent' : 'Saved'} by ${v.by}, ${dateTime(v.createdAt)}. ${v.kind === 'SENT' ? 'This version is kept exactly as the client got it.' : ''}` : 'One moment'}</DialogDescription>
    <div tabIndex={0} role="region" aria-label="The proposal in this version" className="min-h-60 flex-1 overflow-y-auto rounded-2xl bg-frame p-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">{error ? <p role="alert">{errorMessage(error)}</p> : v && <ProposalView content={v.content} variables={v.variables} assets={v.assets} />}</div>
    {restore && v && <div className="flex justify-end"><Button disabled={busy} onClick={async () => { setBusy(true); try { await restore(v.number); toast(`Version ${v.number} is your draft again. The newer text is still in the history.`); close(); } catch (e) { toast.error(errorMessage(e)); } setBusy(false); }}>Use this version</Button></div>}</DialogContent></Dialog>;
}
export const restoreVersion = (id: string, number: number, revision: number) => api<ProposalDetailDto>(`/proposals/${id}/versions/${number}/restore`, json({ revision }));
export const History = ({ events }: { events: ProposalEventDto[] }) => <ol className="space-y-4">{events.map((e, i) => <li key={i} className="flex gap-3 text-sm"><span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-ring" /><div className="min-w-0"><p><span className="font-medium">{PROPOSAL_EVENT[e.type] ?? e.type}</span> by {e.actor.replace(/ <[^>]*>$/, '')}</p>{e.detail && <p className="break-words text-muted-foreground">{e.detail}</p>}<p className="text-xs text-muted-foreground">{dateTime(e.createdAt)}</p></div></li>)}</ol>;
