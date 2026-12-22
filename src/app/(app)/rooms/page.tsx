'use client';
import { roomBody, type RoomDetailDto, type RoomDto } from '@/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import { cardClass } from '@/components/app/doc-card';
import { Empty, LoadError, Loading, nth, Upgrade, useCan, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { Folder } from '@/components/art/folder';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { cardGradient, StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, json } from '@/lib/api';
import { plural, timeAgo } from '@/lib/format';

export default function RoomsPage() {
  const on = useFeature('proposals'), send = useCan('send') && on, [adding, setAdding] = useState(false), { data, error, mutate } = useSWR<{ items: RoomDto[] }>('/rooms', api);
  return <PageFrame title="Deal rooms" action={send && <Button onClick={() => setAdding(true)}>New room</Button>}>
    {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading /> : !data.items.length ? on && <Empty title="One page for each deal" text="Share files, tasks, messages and proposals with a client in one place. They need no account.">{send && <Button onClick={() => setAdding(true)}>New room</Button>}</Empty>
      : <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.items.map((r, i) => <li key={r.id} style={nth(i)} className="stagger animate-enter"><Link href={`/rooms/${r.id}`} className={cardClass}><div className="flex h-28 items-start justify-between rounded-2xl p-2.5" style={{ background: cardGradient(r.closed ? 'stopped' : 'signed') }}><StatusPill status={r.closed ? 'stopped' : 'signed'} label={r.closed ? 'Closed' : 'Open'} /><span className="scale-75 origin-top-right"><Folder tone={r.closed ? 'blue' : 'teal'} /></span></div><div className="px-2 pb-1 pt-3"><h2 className="truncate text-sm font-medium tracking-normal">{r.name}</h2><p className="truncate text-xs text-muted-foreground">{[plural(r.people, 'guest'), plural(r.openTasks, 'open task'), timeAgo(r.updatedAt)].join(' · ')}</p></div></Link></li>)}</ul>}
    {!on && <Upgrade feature="proposals" />}
    <Dialog open={adding} onOpenChange={setAdding}><DialogContent><DialogTitle>New deal room</DialogTitle><DialogDescription>You add people, files and tasks in the next step.</DialogDescription><NewRoom /></DialogContent></Dialog>
  </PageFrame>;
}
function NewRoom() {
  const router = useRouter(), f = useZodForm(roomBody, async (body) => { const r = await api<RoomDetailDto>('/rooms', json(body)); router.push(`/rooms/${r.id}`); });
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Name" name="name" placeholder="Website for Harlow Studio" maxLength={100} autoFocus error={f.errors.name} /><FormField label="Welcome text (optional)" name="welcome" maxLength={1000} error={f.errors.welcome} /><SubmitButton busy={f.busy}>Make room</SubmitButton></form>;
}
