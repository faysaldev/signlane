'use client';
import type { EnvelopeDto, EnvelopeListDto } from '@/shared';
import { CopyIcon, DotsThreeIcon, FolderSimpleIcon, PencilSimpleIcon, StarIcon, TrashIcon, UploadSimpleIcon, UsersIcon } from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import useSWR from 'swr';
import { cn } from 'cn';
import { toast } from 'sonner';
import { CardFace, cardClass } from '@/components/app/doc-card';
import { FolderBar, OrganiseDialog, type Place } from '@/components/app/folders';
import { Confirm, Empty, LoadError, Loading, nth, Pager, SearchBox, useCan, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { useSendNew } from '@/components/app/upload';
import { organise, useTemplate } from '@/components/envelope/template';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, errorMessage, json } from '@/lib/api';
import { plural } from '@/lib/format';
import { ReadyDialog } from '@/components/envelope/ready';
import { usePrefs } from '@/lib/prefs';
import { refreshEnvelopes, useEnvelopes } from '@/lib/hooks';
const PdfThumb = dynamic(() => import('@/components/editor/pdf-thumb'), { ssr: false });

export default function TemplatesPage() {
  const router = useRouter(), create = useSendNew(true), send = useCan('send'), bulk = useFeature('bulk'), { busy, use } = useTemplate();
  const [place, setPlace] = useState<Place>({}), [page, setPage] = useState(1), [q, setQ] = useState('');
  const [placing, setPlacing] = useState<EnvelopeDto | null>(null), [removing, setRemoving] = useState<EnvelopeDto | null>(null);
  const { prefs, save } = usePrefs(), [ready, setReady] = useState(false), plain = !place.folder && !place.tag && !q && page === 1;
  const starred = useSWR<EnvelopeListDto>(plain && prefs.favourites.length ? `/envelopes?template=1&pageSize=50&ids=${prefs.favourites.join(',')}` : null, api).data?.items ?? [];
  const { data, error, mutate } = useEnvelopes({ template: 1, ...place, q, page, pageSize: 12 });
  async function copy(t: EnvelopeDto) { try { const c = await api<EnvelopeDto>(`/envelopes/${t.id}/copy`, json()); void refreshEnvelopes(); router.push(`/envelopes/${c.id}`); } catch (e) { toast.error(errorMessage(e)); } }
  return (
    <PageFrame title="Templates" action={send && <div className="flex gap-2"><Button variant="outline" className="max-sm:hidden" onClick={() => setReady(true)}>Ready made</Button><Button onClick={create}>New template</Button></div>}>
      {send && <Button variant="outline" className="sm:hidden" onClick={() => setReady(true)}>Ready made templates</Button>}
      <SearchBox label="Search templates" value={q} onChange={(v) => { setQ(v); setPage(1); }} />
      <FolderBar kind="TEMPLATE" value={place} onChange={(p) => { setPlace(p); setPage(1); }} />
      {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading />
        : !data.items.length && q ? <p role="status" className="rounded-card bg-tile px-6 py-10 text-center text-sm text-muted-foreground">No template matches “{q}”.</p>
        : !data.items.length ? <Empty title={place.folder || place.tag ? 'Nothing here right now' : 'Make your first template'} text="Set up a document once with its roles and fields, then send it again in seconds.">{send && <div className="flex flex-wrap justify-center gap-2"><Button variant="outline" onClick={() => setReady(true)}>Use a ready made one</Button><Button onClick={create}>New template</Button></div>}</Empty>
        : <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{[...(plain ? starred : []), ...data.items.filter((t) => !plain || !starred.some((s) => s.id === t.id))].map((t, i) => { const star = prefs.favourites.includes(t.id); return (
          <li key={t.id} className="stagger animate-enter" style={nth(i)}><div className={cn(cardClass, 'relative')}>
            <button type="button" aria-pressed={star} aria-label={`Keep ${t.title} at the top`} onClick={() => void save({ favourites: star ? prefs.favourites.filter((x) => x !== t.id) : [t.id, ...prefs.favourites].slice(0, 50) })} className="absolute right-4 top-4 z-10 rounded-lg bg-panel/70 p-1.5 transition-colors duration-200 hover:bg-raised"><StarIcon size={17} weight={star ? 'fill' : 'regular'} /></button>
            <Link href={`/envelopes/${t.id}`} className="block rounded-2xl"><CardFace status="review" label={plural(t.recipients.length, 'role')} title={t.title} meta={[plural(t.documentCount, 'document'), !t.mine && t.owner.name, ...t.tags].filter(Boolean).join(' · ')} aside={t.shared && <UsersIcon size={17} aria-label="Shared with the team" className="shrink-0" />} preview={<div className="min-h-44">{t.firstDocumentId && <PdfThumb id={t.firstDocumentId} kind="original" width={144} />}</div>} /></Link>
            {send && <div className="flex gap-2 px-2 pb-1 pt-2"><Button size="sm" className="flex-1" disabled={!!busy} aria-label={`Use ${t.title}`} onClick={() => void use(t.id)}>{busy === t.id ? 'One moment' : 'Use'}</Button>
              <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="outline" aria-label={`More actions for ${t.title}`}><DotsThreeIcon weight="bold" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
                {bulk && <DropdownMenuItem onSelect={() => router.push(`/bulk?template=${t.id}`)}><UploadSimpleIcon />Send in bulk</DropdownMenuItem>}
                {t.mine && <DropdownMenuItem onSelect={() => router.push(`/envelopes/${t.id}`)}><PencilSimpleIcon />Edit</DropdownMenuItem>}
                <DropdownMenuItem onSelect={() => void copy(t)}><CopyIcon />Duplicate</DropdownMenuItem>
                {t.mine && <DropdownMenuItem onSelect={() => setPlacing(t)}><FolderSimpleIcon />Folder and tags</DropdownMenuItem>}
                {t.mine && <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(t)}><TrashIcon />Delete</DropdownMenuItem>}
              </DropdownMenuContent></DropdownMenu></div>}
          </div></li>); })}</ul>}
      {data && <Pager page={page} total={data.total} size={12} onPage={setPage} />}
      <ReadyDialog open={ready} onClose={() => setReady(false)} />
      <OrganiseDialog kind="TEMPLATE" item={placing && { name: placing.title, folderId: placing.folderId, tags: placing.tags }} onClose={() => setPlacing(null)} save={(v) => organise(placing!.id)(v)} />
      <Confirm open={!!removing} onClose={() => setRemoving(null)} title="Delete this template?" text={`“${removing?.title}” is removed. Envelopes you already made from it stay.`} yes="Delete template" act={async () => { await api(`/envelopes/${removing!.id}`, json({}, 'DELETE')); await refreshEnvelopes(); }} />
    </PageFrame>
  );
}
