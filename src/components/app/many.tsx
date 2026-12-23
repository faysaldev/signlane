'use client';
import type { BatchDto, DocumentDto } from '@/shared';
import { DownloadSimpleIcon, FolderSimpleIcon, TrashIcon, XIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormField, SubmitButton } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, downloadZip, errorMessage, json } from '@/lib/api';
import { plural } from '@/lib/format';
import { useFolders } from '@/lib/hooks';
import { parseTags, refresh } from './folders';
import { Confirm, SelectField } from './parts';

/** What can be done with several documents at once. */
export function ManyBar({ chosen, send, clear }: { chosen: DocumentDto[]; send: boolean; clear: () => void }) {
  const [ask, setAsk] = useState<'move' | 'delete' | null>(null), [busy, setBusy] = useState(false), ids = chosen.map((d) => d.id), n = plural(chosen.length, 'document');
  async function run(body: object, done: string) {
    const r = await api<BatchDto>('/documents/batch', json({ ids, ...body }));
    if (r.done) toast(`${done} ${plural(r.done, 'document')}.`);
    if (r.skipped.length) toast.error(`${plural(r.skipped.length, 'document')} stayed as ${r.skipped.length === 1 ? 'it was' : 'they were'}`, { description: r.skipped.slice(0, 3).map((x) => `${x.name}: ${x.reason}`).join(' ') });
    clear(); void refresh();
  }
  return <>
    <div role="region" aria-label="Chosen documents" className="sticky bottom-0 z-20 mx-auto flex w-fit max-w-full animate-enter flex-wrap items-center justify-center gap-2 rounded-2xl border bg-raised p-2 shadow-lift">
      <span role="status" className="px-2 text-sm font-medium tabular-nums">{chosen.length} chosen</span>
      {send && <Button size="sm" variant="outline" disabled={busy} onClick={() => setAsk('move')}><FolderSimpleIcon />Move or tag</Button>}
      <Button size="sm" variant="outline" disabled={busy || chosen.length > 50} title={chosen.length > 50 ? 'Up to 50 at a time' : undefined} onClick={async () => { setBusy(true); try { await downloadZip(ids); } catch (e) { toast.error(errorMessage(e)); } setBusy(false); }}><DownloadSimpleIcon />{busy ? 'One moment' : 'Download'}</Button>
      {send && <Button size="sm" variant="outline" disabled={busy} onClick={() => setAsk('delete')}><TrashIcon />Delete</Button>}
      <button aria-label="Choose none" onClick={clear} className="rounded-lg p-2 text-menu hover:bg-segment"><XIcon size={16} /></button>
    </div>
    <Dialog open={ask === 'move'} onOpenChange={(o) => !o && setAsk(null)}><DialogContent><DialogTitle>Move or tag {n}</DialogTitle><DialogDescription>Tags are added to the ones a document already has.</DialogDescription>{ask === 'move' && <Move save={async (v) => { await run(v, 'Changed'); setAsk(null); }} />}</DialogContent></Dialog>
    <Confirm open={ask === 'delete'} onClose={() => setAsk(null)} title={`Delete ${n}?`} text="They and their files are deleted for good. Documents that are part of an envelope stay." yes="Delete" act={() => run({ action: 'delete' }, 'Deleted')} />
  </>;
}
function Move({ save }: { save: (v: object) => Promise<void> }) {
  const folders = useFolders('DOCUMENT').data?.items.filter((f) => f.mine) ?? [], [folder, setFolder] = useState('keep'), [tags, setTags] = useState(''), [busy, setBusy] = useState(false), add = parseTags(tags);
  return <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await save({ action: 'organise', ...(folder === 'keep' ? {} : { folderId: folder || null }), ...(add.length ? { addTags: add } : {}) }); } catch (x) { toast.error(errorMessage(x)); setBusy(false); } }}><SelectField label="Folder" value={folder} onChange={(e) => setFolder(e.target.value)}><option value="keep">Leave where they are</option><option value="">No folder</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</SelectField><FormField label="Add tags" value={tags} onChange={(e) => setTags(e.target.value)} hint="Separate tags with commas" /><SubmitButton busy={busy}>Save</SubmitButton></form>;
}
