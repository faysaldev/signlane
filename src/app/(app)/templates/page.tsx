'use client';
import type { EnvelopeDto } from '@/shared';
import { CopyIcon, DotsThreeIcon, FolderSimpleIcon, PencilSimpleIcon, TrashIcon, UploadSimpleIcon, UsersIcon } from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { CardFace, cardClass } from '@/components/app/doc-card';
import { FolderBar, OrganiseDialog, type Place } from '@/components/app/folders';
import { Confirm, Empty, LoadError, Loading, nth, Pager, useCan, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { useSendNew } from '@/components/app/upload';
import { organise, useTemplate } from '@/components/envelope/template';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, errorMessage, json } from '@/lib/api';
import { plural } from '@/lib/format';
import { refreshEnvelopes, useEnvelopes } from '@/lib/hooks';
const PdfThumb = dynamic(() => import('@/components/editor/pdf-thumb'), { ssr: false });

export default function TemplatesPage() {
  const router = useRouter(), create = useSendNew(true), send = useCan('send'), bulk = useFeature('bulk'), { busy, use } = useTemplate();
  const [place, setPlace] = useState<Place>({}), [page, setPage] = useState(1);
  const [placing, setPlacing] = useState<EnvelopeDto | null>(null), [removing, setRemoving] = useState<EnvelopeDto | null>(null);
  const { data, error, mutate } = useEnvelopes({ template: 1, ...place, page, pageSize: 12 });
  async function copy(t: EnvelopeDto) { try { const c = await api<EnvelopeDto>(`/envelopes/${t.id}/copy`, json()); void refreshEnvelopes(); router.push(`/envelopes/${c.id}`); } catch (e) { toast.error(errorMessage(e)); } }
  return (
    <PageFrame title="Templates" action={send && <Button onClick={create}>New template</Button>}>
      <FolderBar kind="TEMPLATE" value={place} onChange={(p) => { setPlace(p); setPage(1); }} />
      {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading />
        : !data.items.length ? <Empty title={place.folder || place.tag ? 'Nothing here right now' : 'Make your first template'} text="Set up a document once with its roles and fields, then send it again in seconds.">{send && <Button onClick={create}>New template</Button>}</Empty>
        : <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{data.items.map((t, i) => (
          <li key={t.id} className="stagger animate-enter" style={nth(i)}><div className={cardClass}>
            <Link href={`/envelopes/${t.id}`} className="block rounded-2xl"><CardFace status="review" label={plural(t.recipients.length, 'role')} title={t.title} meta={[plural(t.documentCount, 'document'), !t.mine && t.owner.name, ...t.tags].filter(Boolean).join(' · ')} aside={t.shared && <UsersIcon size={17} aria-label="Shared with the team" className="shrink-0" />} preview={<div className="min-h-44">{t.firstDocumentId && <PdfThumb id={t.firstDocumentId} kind="original" width={144} />}</div>} /></Link>
            {send && <div className="flex gap-2 px-2 pb-1 pt-2"><Button size="sm" className="flex-1" disabled={!!busy} aria-label={`Use ${t.title}`} onClick={() => void use(t.id)}>{busy === t.id ? 'One moment' : 'Use'}</Button>
              <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="outline" aria-label={`More actions for ${t.title}`}><DotsThreeIcon weight="bold" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
                {bulk && <DropdownMenuItem onSelect={() => router.push(`/bulk?template=${t.id}`)}><UploadSimpleIcon />Send in bulk</DropdownMenuItem>}
                {t.mine && <DropdownMenuItem onSelect={() => router.push(`/envelopes/${t.id}`)}><PencilSimpleIcon />Edit</DropdownMenuItem>}
                <DropdownMenuItem onSelect={() => void copy(t)}><CopyIcon />Duplicate</DropdownMenuItem>
                {t.mine && <DropdownMenuItem onSelect={() => setPlacing(t)}><FolderSimpleIcon />Folder and tags</DropdownMenuItem>}
                {t.mine && <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(t)}><TrashIcon />Delete</DropdownMenuItem>}
              </DropdownMenuContent></DropdownMenu></div>}
          </div></li>))}</ul>}
      {data && <Pager page={page} total={data.total} size={12} onPage={setPage} />}
      <OrganiseDialog kind="TEMPLATE" item={placing && { name: placing.title, folderId: placing.folderId, tags: placing.tags }} onClose={() => setPlacing(null)} save={(v) => organise(placing!.id)(v)} />
      <Confirm open={!!removing} onClose={() => setRemoving(null)} title="Delete this template?" text={`“${removing?.title}” is removed. Envelopes you already made from it stay.`} yes="Delete template" act={async () => { await api(`/envelopes/${removing!.id}`, json({}, 'DELETE')); await refreshEnvelopes(); }} />
    </PageFrame>
  );
}
