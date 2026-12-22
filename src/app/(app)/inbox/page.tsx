'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageFrame } from '@/components/app/shell';
import { Folder, SignaturePaper } from '@/components/art/folder';
import { Button } from '@/components/ui/button';
import { api, errorMessage, json } from '@/lib/api';
import { plural, shortDate, timeAgo } from '@/lib/format';
import { useInbox } from '@/lib/hooks';

export default function InboxPage() {
  const router = useRouter(), { data, error, mutate } = useInbox(), [busy, setBusy] = useState('');
  async function open(id: string) {
    setBusy(id);
    try { await api(`/inbox/${id}/open`, json()); router.push(`/sign/${id}`); } catch (e) { toast.error(errorMessage(e)); setBusy(''); void mutate(); }
  }
  return (
    <PageFrame title="To sign">
      {error && !data ? <div className="rounded-card bg-tile p-10 text-center"><p>{errorMessage(error)}</p><Button variant="outline" className="mt-4" onClick={() => void mutate()}>Try again</Button></div>
        : !data ? <div className="space-y-2" aria-label="Loading">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-card bg-tile" />)}</div>
        : !data.items.length ? <div className="group flex flex-col items-center gap-4 rounded-card bg-tile px-6 py-12 text-center"><Folder tone="orange" papers={<SignaturePaper />} /><h2 className="text-xl">Nothing is waiting for you</h2><p className="max-w-sm text-sm text-muted-foreground">When someone sends a document to your email address, it shows up here.</p></div>
        : <ul className="space-y-3">{data.items.map((x, i) => (
          <li key={x.recipientId} style={{ '--i': i } as React.CSSProperties} className="stagger flex animate-enter flex-wrap items-center gap-4 rounded-card border bg-tile p-5 transition-[box-shadow,border-color] duration-200 hover:border-white hover:shadow-lift">
            <div className="min-w-0 flex-1 basis-56"><h2 className="truncate text-base">{x.title}</h2><p className="text-sm text-muted-foreground">From {x.sender}, {timeAgo(x.sentAt)} · {plural(x.documentCount, 'document')}{x.expiresAt && ` · until ${shortDate(x.expiresAt)}`}</p></div>
            <Button disabled={!!busy} onClick={() => open(x.recipientId)} aria-label={`${x.role === 'APPROVER' ? 'Review' : 'Sign'} ${x.title}`}>{busy === x.recipientId ? 'Opening' : x.role === 'APPROVER' ? 'Review' : 'Sign now'}</Button></li>))}</ul>}
    </PageFrame>
  );
}
