'use client';
import { type FolderDto, type FolderKind, updateFolderBody } from '@/shared';
import { DotsThreeIcon, FolderPlusIcon, FolderSimpleIcon, PencilSimpleIcon, TrashIcon, UsersIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useState } from 'react';
import { toast } from 'sonner';
import { mutate } from 'swr';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, errorMessage, json } from '@/lib/api';
import { refreshDocuments, refreshEnvelopes, useFolders, useMe, useTags } from '@/lib/hooks';
import { Confirm, SelectField, Switch, useCan, useFeature } from './parts';

export const refresh = () => { void refreshDocuments(); void refreshEnvelopes(); return mutate((k) => typeof k === 'string' && (k.startsWith('/folders') || k === '/tags')); };
export interface Place { folder?: string; tag?: string }
/** Folders and a tag filter above a list. */
export function FolderBar({ kind, value, onChange }: { kind: FolderKind; value: Place; onChange: (p: Place) => void }) {
  const folderList = useFolders(kind), tagList = useTags(), folders = folderList.data?.items ?? [], tags = tagList.data?.items ?? [], send = useCan('send'), { data: me } = useMe();
  const [editing, setEditing] = useState<FolderDto | 'new' | null>(null), [removing, setRemoving] = useState<FolderDto | null>(null);
  // Holds its place, so the list below does not move down when the folders arrive.
  if (!me || (!folderList.data && !folderList.error) || (!tagList.data && !tagList.error)) return <div aria-hidden className="h-10 w-36 rounded-xl bg-tile" />;
  if (!send && !folders.length && !tags.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Folders" className="flex flex-wrap items-center gap-2">
        {folders.map((f) => { const on = value.folder === f.id; return (
          <span key={f.id} className={cn('flex h-10 max-w-64 items-center rounded-xl border text-sm transition-[background-color,box-shadow,border-color] duration-200', on ? 'border-ring bg-good-soft' : 'bg-tile hover:border-panel hover:shadow-lift')}>
            <button aria-pressed={on} onClick={() => onChange({ ...value, folder: on ? undefined : f.id })} className="flex h-full min-w-0 items-center gap-2 rounded-xl px-3"><FolderSimpleIcon size={18} weight={on ? 'fill' : 'regular'} className="shrink-0" /><span className="truncate">{f.name}</span>{f.shared && <UsersIcon size={15} aria-label="Shared with the team" className="shrink-0" />}<span className="text-menu">{f.count}</span></button>
            {f.mine && send && <DropdownMenu><DropdownMenuTrigger aria-label={`Actions for folder ${f.name}`} className="mr-1 rounded-lg p-1.5 hover:bg-well"><DotsThreeIcon size={16} weight="bold" /></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => setEditing(f)}><PencilSimpleIcon />Change folder</DropdownMenuItem><DropdownMenuItem variant="destructive" onSelect={() => setRemoving(f)}><TrashIcon />Delete folder</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
          </span>); })}
        {send && <Button variant="outline" onClick={() => setEditing('new')}><FolderPlusIcon />New folder</Button>}
      </div>
      {tags.length > 0 && <select aria-label="Filter by tag" value={value.tag ?? ''} onChange={(e) => onChange({ ...value, tag: e.target.value || undefined })} className="h-10 max-w-48 rounded-lg border bg-panel px-2.5 text-sm"><option value="">All tags</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}><DialogContent aria-describedby={undefined}><DialogTitle>{editing === 'new' ? 'New folder' : 'Change folder'}</DialogTitle>{editing && <FolderForm folder={editing === 'new' ? null : editing} kind={kind} done={() => { setEditing(null); void refresh(); }} />}</DialogContent></Dialog>
      <Confirm open={!!removing} onClose={() => setRemoving(null)} title="Delete this folder?" text={`Nothing inside “${removing?.name}” is deleted. It stays in the list without a folder.`} yes="Delete folder" act={async () => { await api(`/folders/${removing!.id}`, json({}, 'DELETE')); if (value.folder === removing!.id) onChange({ ...value, folder: undefined }); await refresh(); }} />
    </div>
  );
}
function FolderForm({ folder, kind, done }: { folder: FolderDto | null; kind: FolderKind; done: () => void }) {
  const [shared, setShared] = useState(folder?.shared ?? false), teams = useFeature('teams');
  const f = useZodForm(updateFolderBody, async (body) => { await (folder ? api(`/folders/${folder.id}`, json(body, 'PATCH')) : api('/folders', json({ ...body, kind }))); done(); }, () => ({ shared }));
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Name" name="name" maxLength={60} defaultValue={folder?.name} autoFocus error={f.errors.name} />{(teams || shared) && <Switch checked={shared} onChange={(e) => setShared(e.target.checked)}>Everyone in the team can read what is inside</Switch>}<SubmitButton busy={f.busy}>Save folder</SubmitButton></form>;
}
/** Puts one document, envelope or template in a folder and gives it tags. */
export function OrganiseDialog({ item, kind, save, onClose }: { item: { name: string; folderId: string | null; tags: string[] } | null; kind: FolderKind; save: (v: { folderId: string | null; tags: string[] }) => Promise<unknown>; onClose: () => void }) {
  return <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}><DialogContent aria-describedby={undefined}><DialogTitle>Folder and tags</DialogTitle>{item && <Organise item={item} kind={kind} save={async (v) => { await save(v); await refresh(); onClose(); }} />}</DialogContent></Dialog>;
}
export const parseTags = (s: string) => [...new Set(s.split(',').map((t) => t.trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
function Organise({ item, kind, save }: { item: { name: string; folderId: string | null; tags: string[] }; kind: FolderKind; save: (v: { folderId: string | null; tags: string[] }) => Promise<unknown> }) {
  const folders = useFolders(kind).data?.items.filter((f) => f.mine || f.id === item.folderId) ?? [];
  const [folder, setFolder] = useState(item.folderId ?? ''), [tags, setTags] = useState(item.tags.join(', ')), [busy, setBusy] = useState(false);
  return <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await save({ folderId: folder || null, tags: parseTags(tags) }); } catch (x) { toast.error(errorMessage(x)); setBusy(false); } }}><p className="truncate text-sm text-muted-foreground">{item.name}</p><SelectField label="Folder" value={folder} onChange={(e) => setFolder(e.target.value)}><option value="">No folder</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</SelectField><FormField label="Tags" value={tags} onChange={(e) => setTags(e.target.value)} hint="Separate tags with commas" /><SubmitButton busy={busy}>Save</SubmitButton></form>;
}
