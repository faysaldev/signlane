'use client';
import { negotiationBody, type NegotiationDetailDto, type NegotiationDto } from '@/shared';
import { FileTextIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { cardClass } from '@/components/app/doc-card';
import { Empty, LoadError, Loading, nth, Upgrade, useCan, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { Folder } from '@/components/art/folder';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { negotiationStatus } from '@/components/negotiation/negotiation';
import { inputClass } from '@/components/proposal/inputs';
import { cardGradient, StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { api, errorMessage, json, uploadFile } from '@/lib/api';
import { timeAgo } from '@/lib/format';

export default function NegotiationsPage() {
  const on = useFeature('proposals'), send = useCan('send') && on, [adding, setAdding] = useState(false), { data, error, mutate } = useSWR<{ items: NegotiationDto[] }>('/negotiations', api);
  return <PageFrame title="Negotiations" action={send && <Button onClick={() => setAdding(true)}>New negotiation</Button>}>
    {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading /> : !data.items.length ? on && <Empty title="Agree on the words before you sign" text="Both sides suggest changes, accept or refuse them, and see every version. The other side needs no account.">{send && <Button onClick={() => setAdding(true)}>New negotiation</Button>}</Empty>
      : <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.items.map((n, i) => { const st = negotiationStatus(n.status, n.guests.length > 0); return <li key={n.id} style={nth(i)} className="stagger animate-enter"><Link href={`/negotiations/${n.id}`} className={cardClass}><div className="flex h-28 items-start justify-between rounded-2xl p-2.5" style={{ background: cardGradient(st.status) }}><StatusPill {...st} /><span className="origin-top-right scale-75"><Folder tone={n.status === 'AGREED' ? 'teal' : 'blue'} /></span></div><div className="px-2 pb-1 pt-3"><h2 className="truncate text-sm font-medium tracking-normal">{n.title}</h2><p className="truncate text-xs text-muted-foreground">{[n.guests.length ? `With ${n.guests.join(', ')}` : 'Nobody invited yet', `version ${n.version}`, timeAgo(n.updatedAt)].join(' · ')}</p>{n.waiting > 0 && <p className="mt-1 text-xs font-medium text-good">{n.waiting === 1 ? '1 change waits for you' : `${n.waiting} changes wait for you`}</p>}</div></Link></li>; })}</ul>}
    {!on && <Upgrade feature="proposals" />}
    <Dialog open={adding} onOpenChange={setAdding}><DialogContent className="max-h-[94dvh] overflow-y-auto"><DialogTitle>New negotiation</DialogTitle><DialogDescription>Nobody outside your team sees it until you invite them.</DialogDescription><Start /></DialogContent></Dialog>
  </PageFrame>;
}
function Start() {
  const router = useRouter(), [writing, setWriting] = useState(false), [busy, setBusy] = useState(false), pick = useRef<HTMLInputElement>(null), f = useZodForm(negotiationBody, async (b) => { router.push(`/negotiations/${(await api<NegotiationDetailDto>('/negotiations', json(b))).id}`); });
  const upload = async (file: File) => { setBusy(true); try { router.push(`/negotiations/${(await uploadFile<NegotiationDetailDto>(file, undefined, '/negotiations/file')).id}`); } catch (e) { toast.error(errorMessage(e)); setBusy(false); } };
  const choice = 'flex w-full items-start gap-4 rounded-2xl border bg-tile p-4 text-left transition-colors duration-200 hover:bg-segment disabled:opacity-60';
  if (!writing) return <div className="space-y-3"><input ref={pick} type="file" accept=".docx,.pdf,application/pdf" aria-label="Choose a Word file or PDF" tabIndex={-1} className="sr-only" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void upload(x); }} />
    <button type="button" className={choice} disabled={busy} onClick={() => pick.current?.click()}><UploadSimpleIcon size={22} className="mt-0.5 shrink-0" /><span><span className="block font-medium">{busy ? 'Reading the file' : 'Upload a file'}</span><span className="block text-sm text-muted-foreground">A Word file keeps its look while you both change the words. A PDF can be commented on.</span></span></button>
    <button type="button" className={choice} disabled={busy} onClick={() => setWriting(true)}><FileTextIcon size={22} className="mt-0.5 shrink-0" /><span><span className="block font-medium">Write or paste the text</span><span className="block text-sm text-muted-foreground">You can keep changing it until you invite someone.</span></span></button></div>;
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Name" name="title" placeholder="Supply agreement" maxLength={200} autoFocus error={f.errors.title} /><div className="space-y-2"><Label htmlFor="agreement-text">Text (optional)</Label><textarea id="agreement-text" name="text" rows={10} className={`${inputClass} h-auto py-2`} /><p className="text-xs text-muted-foreground">Each line is one part. Start a line with # for a title, ## for a heading or - for a list.</p></div><SubmitButton busy={f.busy}>Create</SubmitButton></form>;
}
