'use client';
import type { EnvelopeDto } from '@/shared';
import { cn } from 'cn';
import Link from 'next/link';
import { useState } from 'react';
import { FolderBar, type Place } from '@/components/app/folders';
import { SearchBox, useCan, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { useSendNew } from '@/components/app/upload';
import { Folder } from '@/components/art/folder';
import { PeopleStack } from '@/components/envelope/people';
import { envelopeStatus, StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api';
import { plural, shortDate } from '@/lib/format';
import { refreshEnvelopes, useEnvelopes } from '@/lib/hooks';

const TABS = [[undefined, 'All', 'all'], ['draft', 'Drafts', 'draft'], ['awaiting', 'Awaiting', 'awaiting'], ['completed', 'Completed', 'completed'], ['stopped', 'Stopped', 'stopped']] as const;
const progress = (e: EnvelopeDto) => { const all = e.recipients.filter((r) => (r.role === 'SIGNER' || r.role === 'APPROVER') && r.status !== 'SKIPPED'); return `${all.filter((r) => r.status === 'COMPLETED').length} of ${all.length} done`; };
export default function EnvelopesPage() {
  const send = useSendNew(), may = useCan('send'), [place, setPlace] = useState<Place>({}), teams = useFeature('teams');
  const [view, setView] = useState<(typeof TABS)[number][0]>(), [page, setPage] = useState(1), [q, setQ] = useState('');
  const { data, error } = useEnvelopes({ ...place, q, view, page, pageSize: 15 });
  const last = data ? Math.max(1, Math.ceil(data.total / 15)) : 1;
  return (
    <PageFrame title="Agreements" action={may && <Button onClick={send}>Send a file</Button>}>
      <SearchBox label="Search agreements" value={q} onChange={(v) => { setQ(v); setPage(1); }} />
      <FolderBar kind="DOCUMENT" value={place} onChange={(p) => { setPlace(p); setPage(1); }} />
      <div role="group" aria-label="Filter by status" className="flex w-fit max-w-full overflow-x-auto rounded-xl bg-segment p-1">{TABS.map(([key, label, count]) => <button key={label} aria-pressed={view === key} onClick={() => { setView(key); setPage(1); }} className={cn('flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm transition-[background-color,box-shadow] duration-200', view === key ? 'bg-raised shadow-soft' : 'text-muted-foreground hover:text-foreground')}>{label}<span className="min-w-[1ch] tabular-nums text-muted-foreground">{data?.counts[count] ?? ''}</span></button>)}</div>
      {error && !data ? <div className="rounded-card bg-tile p-10 text-center"><p>{errorMessage(error)}</p><Button variant="outline" className="mt-4" onClick={() => void refreshEnvelopes()}>Try again</Button></div>
        : !data ? <div className="space-y-2" aria-label="Loading">{[0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-tile" />)}</div>
        : !data.items.length ? q ? <p role="status" className="rounded-card bg-tile px-6 py-10 text-center text-sm text-muted-foreground">No agreement matches “{q}”. Try another word from its subject.</p> : <div className="group flex flex-col items-center gap-4 rounded-card bg-tile px-6 py-12 text-center"><Folder tone="teal" /><h2 className="text-xl">{view || place.folder || place.tag ? 'Nothing here right now' : 'Send your first document'}</h2><p className="max-w-sm text-sm text-muted-foreground">Upload a file, add the people who sign, and follow every step here.</p>{may && <Button onClick={send}>Send a file</Button>}</div>
        : <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
          <thead><tr className="text-left text-muted-foreground [&>th]:h-12 [&>th]:bg-muted [&>th]:font-normal"><th scope="col" className="rounded-l-xl pl-4">Agreement</th><th scope="col" className="w-36 max-sm:w-28">People</th><th scope="col" className="hidden w-36 md:table-cell">Status</th><th scope="col" className="hidden w-32 lg:table-cell">Edited</th><th scope="col" className="hidden w-28 rounded-r-xl sm:table-cell">Action</th></tr></thead>
          <tbody>{data.items.map((e, i) => (
            <tr key={e.id} style={{ '--i': i } as React.CSSProperties} className="stagger animate-row transition-colors duration-200 hover:bg-segment! [&>td]:h-17 [&>td]:border-b [&:last-child>td]:border-0">
              <td className="pl-4 pr-3"><Link href={`/envelopes/${e.id}`} className="block rounded-lg"><span title={e.title} className="block font-medium max-sm:line-clamp-2 max-sm:break-words sm:truncate">{e.title}</span><span className="block truncate text-xs text-muted-foreground"><span className="md:hidden">{envelopeStatus(e.status).label} · </span>{plural(e.documentCount, 'document')}{e.sentAt && ` · ${progress(e)}`}{teams && ` · ${e.owner.name}`}{e.tags.length > 0 && ` · ${e.tags.join(', ')}`}</span></Link></td>
              <td><PeopleStack people={e.recipients} /></td><td className="hidden md:table-cell"><StatusPill {...envelopeStatus(e.status)} className="border-border bg-panel" /></td><td className="hidden text-muted-foreground lg:table-cell">{shortDate(e.updatedAt)}</td>
              <td className="hidden sm:table-cell"><Button size="sm" variant={e.status === 'DRAFT' && e.mine ? 'default' : 'outline'} asChild><Link href={`/envelopes/${e.id}`} aria-label={`${e.status === 'DRAFT' && e.mine ? 'Continue' : 'View'} ${e.title}`}>{e.status === 'DRAFT' ? 'Continue' : 'View'}</Link></Button></td>
            </tr>))}</tbody></table>}
      {last > 1 && <div className="flex items-center justify-end gap-3 text-sm"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span>Page {page} of {last}</span><Button size="sm" variant="outline" disabled={page >= last} onClick={() => setPage(page + 1)}>Next</Button></div>}
    </PageFrame>
  );
}
