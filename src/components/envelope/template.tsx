'use client';
import { displayName, type EnvelopeDetailDto, type EnvelopeDto } from '@/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { saveTemplateBody } from '@/shared';
import { Switch, useCan, useFeature } from '@/components/app/parts';
import { parseTags } from '@/components/app/folders';
import { SelectField } from '@/components/app/parts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, errorMessage, json } from '@/lib/api';
import { pages } from '@/lib/format';
import { refreshEnvelopes, useFolders } from '@/lib/hooks';
import { PersonAvatar, ROLE } from './people';
import type { DraftState } from './use-draft';
import { PageFrame } from '@/components/app/shell';

export function useTemplate() {
  const router = useRouter(), [busy, setBusy] = useState('');
  const use = async (id: string) => { setBusy(id); try { const e = await api<EnvelopeDetailDto>(`/envelopes/${id}/use`, json()); void refreshEnvelopes(); router.push(`/envelopes/${e.id}`); } catch (x) { toast.error(errorMessage(x)); setBusy(''); } };
  return { busy, use };
}
export const organise = (id: string) => (v: { folderId: string | null; tags: string[] }) => api(`/envelopes/${id}`, json(v, 'PATCH'));

/** The last step for a template: settings every envelope made from it starts with. */
export function TemplateSettings({ d }: { d: DraftState }) {
  const teams = useFeature('teams'), folders = useFolders('TEMPLATE').data?.items.filter((f) => f.mine || f.id === d.draft.folderId) ?? [], [tags, setTags] = useState(d.draft.tags.join(', '));
  return (
    <section className="space-y-4 rounded-card border bg-tile p-5"><h2 className="text-xl">Where it is kept</h2>
      <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Folder" value={d.draft.folderId ?? ''} onChange={(e) => d.set({ folderId: e.target.value || null })}><option value="">No folder</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</SelectField>
        <FormField label="Tags" value={tags} onChange={(e) => { setTags(e.target.value); d.set({ tags: parseTags(e.target.value) }); }} hint="Separate tags with commas" /></div>
      {(teams || d.draft.shared) && <Switch checked={d.draft.shared} onChange={(e) => d.set({ shared: e.target.checked })}>Everyone in the team can use this template</Switch>}
    </section>
  );
}
/** A shared template that belongs to someone else. */
export function TemplateView({ env }: { env: EnvelopeDetailDto }) {
  const { busy, use } = useTemplate(), send = useCan('send');
  return (
    <PageFrame title={env.title} action={send && <Button disabled={!!busy} onClick={() => void use(env.id)}>{busy ? 'One moment' : 'Use template'}</Button>}>
      <p className="text-sm text-muted-foreground">Shared by {env.owner.name}. You can use it, and only they or an admin can change it.</p>
      <section className="space-y-4"><h2 className="text-2xl">Roles</h2><ul className="space-y-3">{env.recipients.map((r) => <li key={r.id} className="flex items-center gap-3 rounded-card border bg-tile p-4"><PersonAvatar name={r.groupName ?? displayName(r)} position={r.position} /><p className="text-sm"><span className="block font-medium">{r.groupName ?? displayName(r)}</span><span className="text-muted-foreground">{ROLE[r.role].label}</span></p></li>)}</ul></section>
      <section className="space-y-4"><h2 className="text-2xl">Documents</h2><ul className="space-y-2">{env.documents.map((x) => <li key={x.id} className="rounded-2xl border bg-tile px-4 py-3 text-sm"><span className="font-medium">{x.name}</span><span className="block text-xs text-muted-foreground">{pages(x.pageCount)}</span></li>)}</ul></section>
    </PageFrame>
  );
}
export function SaveTemplateDialog({ env, onClose }: { env: Pick<EnvelopeDto, 'id' | 'title'> | null; onClose: () => void }) {
  return <Dialog open={!!env} onOpenChange={(o) => !o && onClose()}><DialogContent><DialogTitle>Save as a template</DialogTitle><DialogDescription>The documents, fields and roles are copied. Names, emails and answers are left out.</DialogDescription>{env && <SaveForm env={env} />}</DialogContent></Dialog>;
}
function SaveForm({ env }: { env: Pick<EnvelopeDto, 'id' | 'title'> }) {
  const router = useRouter();
  const f = useZodForm(saveTemplateBody, async (body) => { const t = await api<EnvelopeDetailDto>(`/envelopes/${env.id}/template`, json(body)); void refreshEnvelopes(); toast('Template saved.'); router.push(`/envelopes/${t.id}`); });
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Name" name="title" maxLength={200} defaultValue={env.title} autoFocus error={f.errors.title} /><SubmitButton busy={f.busy}>Save template</SubmitButton></form>;
}
