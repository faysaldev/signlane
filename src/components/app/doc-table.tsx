'use client';
import { type DocumentDto, documentName } from '@/shared';
import { CaretDownIcon, CaretUpDownIcon, CaretUpIcon, CheckCircleIcon, ClockIcon, DotsThreeIcon, DownloadSimpleIcon, FileDashedIcon, FileTextIcon, PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { FolderSimpleIcon, StackIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import Link from 'next/link';
import { useState } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Folder } from '@/components/art/folder';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { documentHref, documentStatus, StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, downloadFile, errorMessage, json } from '@/lib/api';
import { fileSize, pages, shortDate } from '@/lib/format';
import { refreshDocuments, useDocuments } from '@/lib/hooks';
import { useMe } from '@/lib/hooks';
import { FolderBar, OrganiseDialog, type Place } from './folders';
import { titleOf } from './doc-card';
import { ManyBar } from './many';
import { SearchBox } from './parts';
import { useUpload } from './upload';

export function PdfBadge() {
  return <span aria-hidden className="relative flex h-9 w-8 shrink-0 items-end rounded-md border border-[#e3e3de] bg-panel"><span className="-ml-1 mb-1 rounded bg-[#D83A41] px-1 py-px text-[9px] font-semibold text-white">PDF</span></span>;
}
const TABS = [{ key: undefined, label: 'All', icon: FileTextIcon, count: 'all' }, { key: 'DRAFT', label: 'Drafts', icon: FileDashedIcon, count: 'draft' }, { key: 'AWAITING', label: 'Awaiting', icon: ClockIcon, count: 'awaiting' }, { key: 'COMPLETED', label: 'Signed', icon: CheckCircleIcon, count: 'completed' }] as const;
type Sort = 'name' | 'updatedAt';

export function DocTable({ pageSize = 6, heading }: { pageSize?: number; heading?: string }) {
  const { pick } = useUpload(), { data: me } = useMe();
  const send = !!me?.workspace.can.includes('send'), mine = (d: DocumentDto) => send && (d.owner.id === me!.id || me!.workspace.can.includes('team'));
  const [q, setQ] = useState(''), [place, setPlace] = useState<Place>({}), [organising, setOrganising] = useState<DocumentDto | null>(null);
  const [status, setStatus] = useState<'DRAFT' | 'AWAITING' | 'COMPLETED'>();
  const [sort, setSort] = useState<{ by: Sort; dir: 'asc' | 'desc' }>({ by: 'updatedAt', dir: 'desc' });
  const [page, setPage] = useState(1);
  const [renaming, setRenaming] = useState<DocumentDto | null>(null);
  const [deleting, setDeleting] = useState<DocumentDto | null>(null);
  const many = !heading, [chosen, setChosen] = useState<ReadonlyMap<string, DocumentDto>>(new Map()), none = () => setChosen(new Map());
  const flip = (docs: DocumentDto[], on: boolean) => setChosen((c) => { const n = new Map(c); for (const d of docs) if (on) n.set(d.id, d); else n.delete(d.id); return n; });
  const { data, error, isLoading } = useDocuments({ ...place, q, status, sort: sort.by, dir: sort.dir, page, pageSize });
  const last = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;
  if (page > last) setPage(last); // the last row of the last page was deleted

  const head = (by: Sort, label: string) => {
    const on = sort.by === by, I = !on ? CaretUpDownIcon : sort.dir === 'asc' ? CaretUpIcon : CaretDownIcon;
    return <button className="flex items-center gap-1.5 rounded" onClick={() => { setPage(1); setSort({ by, dir: on ? (sort.dir === 'asc' ? 'desc' : 'asc') : by === 'name' ? 'asc' : 'desc' }); }}>{label}<I size={14} /></button>;
  };
  return (
    <section aria-label={heading ?? 'Documents'} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {heading && <h2 className="text-2xl">{heading}</h2>}
        <div role="group" aria-label="Filter by status" className="flex max-w-full overflow-x-auto rounded-xl bg-segment p-1">
          {TABS.map((t) => (
            <button key={t.label} aria-pressed={status === t.key} onClick={() => { setStatus(t.key); setPage(1); none(); }} className={cn('flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm transition-[background-color,box-shadow] duration-200', status === t.key ? 'bg-raised shadow-soft' : 'text-muted-foreground hover:text-foreground')}>
              <t.icon size={16} />{t.label}<span className="min-w-[1ch] tabular-nums text-muted-foreground">{data?.counts[t.count] ?? ''}</span>
            </button>
          ))}
        </div>
      </div>
      {!heading && <SearchBox label="Search my files" value={q} onChange={(v) => { setQ(v); setPage(1); none(); }} />}
      {!heading && <FolderBar kind="DOCUMENT" value={place} onChange={(p) => { setPlace(p); setPage(1); none(); }} />}
      {error && !data ? <div className="rounded-card bg-tile p-10 text-center"><p>{errorMessage(error)}</p><Button variant="outline" className="mt-4" onClick={() => void refreshDocuments()}>Try again</Button></div>
        : isLoading && !data ? <div className="space-y-2" aria-label="Loading">{[0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-tile" />)}</div>
        : !data?.items.length ? q ? <p role="status" className="rounded-card bg-tile px-6 py-10 text-center text-sm text-muted-foreground">No file matches “{q}”. Try another word from its name or subject.</p> : (
          <div className="group flex flex-col items-center gap-4 rounded-card bg-tile px-6 py-12 text-center">
            <Folder tone="blue" />
            <h3 className="text-xl">{place.folder || place.tag ? 'Nothing here yet' : status === 'COMPLETED' ? 'No signed documents yet' : status === 'DRAFT' ? 'No drafts right now' : status === 'AWAITING' ? 'Nothing is out for signature' : 'Your documents will live here'}</h3>
            <p className="max-w-sm text-sm text-muted-foreground">{status === 'AWAITING' ? 'Open a draft and choose Send to others. You can follow it here.' : place.folder || place.tag ? 'Use the menu of a document to add a folder or a tag.' : 'Upload a file, then sign it yourself or send it to others.'}</p>
            {send && <Button onClick={() => pick()}>Upload a file</Button>}
          </div>
        ) : (
          <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
            <thead><tr className="text-left text-muted-foreground [&>th]:h-12 [&>th]:bg-muted [&>th]:font-normal">
              {many && <th scope="col" className="w-11 rounded-l-xl pl-3"><input type="checkbox" aria-label="Choose all on this page" checked={data.items.every((d) => chosen.has(d.id))} ref={(n) => { if (n) n.indeterminate = data.items.some((d) => chosen.has(d.id)) && !data.items.every((d) => chosen.has(d.id)); }} onChange={(e) => flip(data.items, e.target.checked)} className="block size-5 accent-[#5c8514]" /></th>}
              <th scope="col" className={many ? 'pl-1' : 'rounded-l-xl pl-4'}>{head('name', 'Document')}</th><th scope="col" className="hidden w-32 md:table-cell">Status</th><th scope="col" className="hidden w-28 xl:table-cell">Size</th><th scope="col" className="hidden w-36 sm:table-cell">{head('updatedAt', 'Edited')}</th><th scope="col" className="w-28 max-sm:w-24">Action</th><th scope="col" className="w-12 rounded-r-xl max-sm:w-9"><span className="sr-only">More</span></th>
            </tr></thead>
            <tbody>
              {data.items.map((d, i) => (
                <tr key={d.id} style={{ '--i': i } as React.CSSProperties} className="stagger animate-row transition-colors duration-200 hover:bg-segment! [&>td]:h-17 [&>td]:border-b [&:last-child>td]:border-0">
                  {many && <td className="pl-3"><input type="checkbox" aria-label={`Choose ${d.name}`} checked={chosen.has(d.id)} onChange={(e) => flip([d], e.target.checked)} className="block size-5 accent-[#5c8514]" /></td>}
                  <td className={cn('pr-3', many ? 'pl-1' : 'pl-4')}><Link href={documentHref(d)} className="flex items-center gap-4 rounded-lg max-sm:gap-3 max-sm:py-2"><PdfBadge /><span className="min-w-0"><span title={titleOf(d)} className="block font-medium max-sm:line-clamp-2 max-sm:break-words sm:truncate">{titleOf(d)}</span><span className="block truncate text-xs text-muted-foreground">{titleOf(d) !== d.name && `${d.name} · `}{pages(d.pageCount)}{me && d.owner.id !== me.id && ` · ${d.owner.name}`}{d.tags.length > 0 && ` · ${d.tags.join(', ')}`}</span></span></Link></td>
                  <td className="hidden md:table-cell"><StatusPill {...documentStatus(d)} className="border-border bg-panel" /></td>
                  <td className="hidden text-muted-foreground xl:table-cell">{fileSize(d.sizeBytes)}</td>
                  <td className="hidden text-muted-foreground sm:table-cell">{shortDate(d.updatedAt)}</td>
                  <td>{d.status === 'COMPLETED' ? <Button size="sm" variant="outline" onClick={() => downloadFile(d.id, 'final').catch((e) => toast.error(errorMessage(e)))}>Download</Button> : <Button size="sm" variant={d.envelope && d.envelope.status !== 'DRAFT' ? 'outline' : 'default'} asChild><Link href={documentHref(d)}>{!d.envelope ? (d.owner.id === me?.id && send ? 'Sign now' : 'View') : d.envelope.status === 'DRAFT' ? 'Continue' : 'View'}</Link></Button>}</td>
                  <td>
                    <DropdownMenu>
                      <DropdownMenuTrigger aria-label={`More actions for ${d.name}`} className="rounded-lg p-2 hover:bg-well"><DotsThreeIcon size={18} weight="bold" /></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {mine(d) && <DropdownMenuItem onSelect={() => setOrganising(d)}><FolderSimpleIcon />Folder and tags</DropdownMenuItem>}
                        {send && <DropdownMenuItem asChild><Link href={`/arrange?from=${d.id}`}><StackIcon />Arrange or combine pages</Link></DropdownMenuItem>}
                        {mine(d) && (!d.envelope || d.envelope.status === 'DRAFT') && <DropdownMenuItem onSelect={() => setRenaming(d)}><PencilSimpleIcon />Rename</DropdownMenuItem>}
                        <DropdownMenuItem onSelect={() => downloadFile(d.id, 'original').catch((e) => toast.error(errorMessage(e)))}><DownloadSimpleIcon />Download original</DropdownMenuItem>
                        {mine(d) && !d.envelope && <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(d)}><TrashIcon />Delete</DropdownMenuItem>}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      {last > 1 && <div className="flex items-center justify-end gap-3 text-sm"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span>Page {page} of {last}</span><Button size="sm" variant="outline" disabled={page >= last} onClick={() => setPage(page + 1)}>Next</Button></div>}
      {chosen.size > 0 && <ManyBar chosen={[...chosen.values()]} send={send} clear={none} />}
      <OrganiseDialog kind="DOCUMENT" item={organising} onClose={() => setOrganising(null)} save={(v) => api(`/documents/${organising!.id}`, json(v, 'PATCH'))} />
      <Dialog open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent aria-describedby={undefined}><DialogTitle>Rename document</DialogTitle>{renaming && <RenameForm doc={renaming} done={() => setRenaming(null)} />}</DialogContent>
      </Dialog>
      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogTitle>Delete this document?</DialogTitle>
          <DialogDescription>“{deleting?.name}” and its files will be deleted for good. This cannot be undone.</DialogDescription>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>Keep it</Button>
            <Button variant="destructive" onClick={async () => { const d = deleting!; setDeleting(null); try { await api(`/documents/${d.id}`, { method: 'DELETE', body: {} }); toast(`Deleted ${d.name}`); } catch (e) { toast.error(errorMessage(e)); } void refreshDocuments(); }}>Delete</Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
function RenameForm({ doc, done }: { doc: DocumentDto; done: () => void }) {
  const f = useZodForm(z.strictObject({ name: documentName }), async (body) => { await api(`/documents/${doc.id}`, { method: 'PATCH', body }); void refreshDocuments(); done(); });
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Name" name="name" defaultValue={doc.name} autoFocus error={f.errors.name} /><SubmitButton busy={f.busy}>Save name</SubmitButton></form>;
}
