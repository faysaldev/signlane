'use client';
import { type EnvelopeDetailDto, mustAct, type SignViewDto } from '@/shared';
import { XIcon } from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import useSWR from 'swr';
import { LoadError } from '@/components/app/parts';
import { useBrandColor } from '@/components/brand';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { LangProvider } from '@/lib/lang';
import { calledIn } from './people';
const Desk = dynamic(() => import('@/components/sign/desk').then((m) => m.Desk), { ssr: false });

/** The real signing page, filled in for one person. Nothing is saved, sent or recorded. */
export function PreviewDialog({ env, open, onClose }: { env: EnvelopeDetailDto; open: boolean; onClose: () => void }) {
  return <Dialog open={open} onOpenChange={(o) => !o && onClose()}><DialogContent showCloseButton={false} aria-describedby={undefined} className="paper flex h-[calc(100dvh-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">{open && <Inside env={env} onClose={onClose} />}</DialogContent></Dialog>;
}
function Inside({ env, onClose }: { env: EnvelopeDetailDto; onClose: () => void }) {
  const people = env.recipients.filter((r) => mustAct(r.role) || r.role === 'VIEWER'), [who, setWho] = useState(people[0]?.id ?? ''), [visit, setVisit] = useState(0);
  const { data, error, mutate } = useSWR<SignViewDto>(who ? [`/envelopes/${env.id}/recipients/${who}/preview`, visit] : null, ([p]: [string, number]) => api<SignViewDto>(p), { revalidateOnFocus: false });
  useBrandColor(data?.brand);
  return <>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-warn-soft px-4 py-2.5 text-warn">
      <DialogTitle className="text-base">Preview</DialogTitle>
      <label className="flex min-w-0 items-center gap-2 text-sm"><span>As</span><select value={who} onChange={(e) => setWho(e.target.value)} className="h-9 max-w-48 rounded-lg border bg-panel px-2 text-foreground">{people.map((r) => <option key={r.id} value={r.id}>{calledIn(r)}</option>)}</select></label>
      <p className="flex-1 text-sm max-sm:hidden">Nothing here is saved or sent.</p>
      <button aria-label="Close preview" onClick={onClose} className="ml-auto rounded-lg p-2 hover:bg-raised"><XIcon size={18} /></button>
    </div>
    <div className="min-h-0 flex-1">{error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <div className="h-full animate-pulse bg-tile" role="status" aria-label="Loading" />
      : !data.documents.length ? <p className="p-10 text-center">This person does not see any document.</p>
      : <LangProvider lang={data.recipient.language}><Desk key={`${who}:${visit}`} id={who} view={data} preview={(again) => (again ? setVisit(visit + 1) : onClose())} refresh={async () => {}} handBack={() => {}} setLang={() => {}} /></LangProvider>}</div>
  </>;
}
