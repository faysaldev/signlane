'use client';
import { type DocumentDetailDto, type EnvelopeDetailDto, displayName, mustAct, personColor } from '@/shared';
import { ArrowLeftIcon, CheckIcon, DotsThreeIcon, StackIcon, TrashIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { EditorSkeleton } from '@/components/editor/skeleton';
import { pendingSaves } from '@/components/editor/use-fields';
import { EditableTitle, OtherTab } from '@/components/app/title';
import { HelpButton } from '@/components/app/help';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, errorMessage, json } from '@/lib/api';
import { plural } from '@/lib/format';
import { tell } from '@/lib/embed';
import { useEmbedded } from '@/lib/embed-context';
import { refreshEnvelopes } from '@/lib/hooks';
import { useOtherTab } from '@/lib/other-tab';
import { PeopleStep } from './people-step';
import { ReviewStep } from './review-step';
import { SaveTemplateDialog, useTemplate } from './template';
import { useDraft } from './use-draft';
const Editor = dynamic(() => import('@/components/editor/editor').then((m) => m.Editor), { ssr: false, loading: () => <EditorSkeleton /> });

const STEPS = ['People', 'Fields', 'Review'] as const;
type Step = (typeof STEPS)[number];
export function Builder({ env, onChange }: { env: EnvelopeDetailDto; onChange: (e: EnvelopeDetailDto) => void }) {
  const router = useRouter(), embedded = useEmbedded();
  const d = useDraft(env, onChange), other = useOtherTab(env.id);
  const template = env.status === 'TEMPLATE', { busy: starting, use } = useTemplate(), [saving, setSaving] = useState(false), home = template ? '/templates' : '/envelopes';
  const label = (s: Step) => (template ? { People: 'Roles', Fields: 'Fields', Review: 'Settings' }[s] : s);
  const [step, setStep] = useState<Step>('People');
  const [strict, setStrict] = useState(false), [busy, setBusy] = useState(false);
  const signers = env.recipients.filter((r) => r.role === 'SIGNER');
  const steps = STEPS.filter((s) => s !== 'Fields' || d.draft.people.some((p) => p.role === 'SIGNER'));
  const at = steps.indexOf(step);

  async function go(to: Step) {
    if (to === step || busy) return;
    if (to !== 'People') {
      setStrict(true);
      if (Object.keys(d.errors).length || Object.keys(d.gaps).length) return void toast.error(step === 'Review' ? 'Check the marked fields first.' : 'Check the names and emails first.');
      if (!d.draft.people.some((p) => (p.name.trim() || p.roleName.trim() || p.groupId) && mustAct(p.role))) return void toast.error(template ? 'Add at least one role that signs or approves.' : 'Add at least one person who signs or approves.');
    }
    setBusy(true);
    try {
      await d.flush();
      setStep(to);
      if (to === 'Review' || step === 'Fields') { // the field counts come from the server, after the last field changes are saved
        await new Promise((r) => setTimeout(r)); // lets the editor close and start its last save
        await Promise.all(env.documents.map((x) => pendingSaves.get(x.id)));
        onChange(await api<EnvelopeDetailDto>(`/envelopes/${env.id}`));
      }
    } catch (e) { toast.error(errorMessage(e)); }
    setBusy(false);
  }
  return (
    <div className="flex h-full flex-col">
      <title>{d.draft.title || (template ? 'New template' : 'New envelope')}</title>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2.5 sm:px-5">
        {!embedded && <Link href={home} aria-label={template ? 'Back to templates' : 'Back to agreements'} className="rounded-lg p-2 hover:bg-segment"><ArrowLeftIcon size={18} /></Link>}
        <div className="min-w-0 flex-1"><EditableTitle value={d.draft.title} what={template ? 'template' : 'agreement'} onSave={(title) => d.set({ title })} /><p role="status" className={cn('truncate text-xs', d.problem ? 'text-destructive' : 'text-muted-foreground')}>{step === 'Fields' && !d.problem ? plural(env.documents.length, 'document') : d.saveText}</p></div>
        <nav aria-label="Steps" className="order-last flex w-full justify-center rounded-xl bg-segment p-1 md:order-none md:w-auto">
          {steps.map((s, i) => <button key={s} aria-current={s === step ? 'step' : undefined} onClick={() => void go(s)} className={cn('flex h-8 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm transition-[background-color,box-shadow] duration-200 md:flex-none', s === step ? 'bg-raised shadow-soft' : 'text-menu hover:text-foreground')}><span className={cn('flex size-5 items-center justify-center rounded-full text-xs', i < at ? 'bg-primary text-primary-foreground' : 'bg-well')}>{i < at ? <CheckIcon size={11} weight="bold" /> : i + 1}</span>{label(s)}</button>)}
        </nav>
        {!embedded && <HelpButton className="shrink-0 rounded-lg p-2 hover:bg-segment" />}
        {!embedded && <DropdownMenu>
          <DropdownMenuTrigger aria-label="More actions" className="rounded-lg p-2 hover:bg-segment"><DotsThreeIcon size={20} weight="bold" /></DropdownMenuTrigger>
          <DropdownMenuContent align="end">{!template && <DropdownMenuItem onSelect={() => { void d.flush().then(() => setSaving(true), (e) => toast.error(errorMessage(e))); }}><StackIcon />Save as a template</DropdownMenuItem>}<DropdownMenuItem variant="destructive" onSelect={async () => { try { await api(`/envelopes/${env.id}`, json({}, 'DELETE')); void refreshEnvelopes(); toast(`${template ? 'Template' : 'Draft'} deleted. Its documents are in My files.`); router.replace(home); } catch (e) { toast.error(errorMessage(e)); } }}><TrashIcon />{template ? 'Delete template' : 'Delete draft'}</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>}
        {step !== 'Review' ? <Button disabled={busy} onClick={() => void go(steps[at + 1]!)}>Next</Button> : embedded ? template && <Button onClick={() => void d.flush().then(() => { tell(embedded, 'saved', env.id); toast('Saved.'); }, (e) => toast.error(errorMessage(e)))}>Done</Button> : template && <Button disabled={!!starting} onClick={() => void d.flush().then(() => use(env.id), (e) => toast.error(errorMessage(e)))}>{starting ? 'One moment' : 'Use template'}</Button>}
        <SaveTemplateDialog env={saving ? env : null} onClose={() => setSaving(false)} />
      </div>
      {d.problem?.conflict && <div role="alert" className="flex items-center justify-center gap-4 bg-danger-soft px-4 py-2 text-sm text-destructive">{d.problem.message}<Button size="sm" variant="outline" onClick={() => window.location.reload()}>Reload</Button></div>}
      {other && !d.problem?.conflict && <OtherTab what={template ? 'template' : 'agreement'} />}
      {step === 'Fields' ? <FieldsStep env={env} signers={signers.map((r) => ({ id: r.id, step: r.step, name: r.groupName ?? displayName(r), color: personColor(r.position) }))} />
        : <div key={step} className="min-h-0 flex-1 overflow-y-auto px-4 py-8 sm:px-8"><div className="mx-auto max-w-3xl animate-enter">{step === 'People' ? <PeopleStep env={env} d={d} strict={strict} onChange={onChange} /> : <ReviewStep env={env} d={d} onChange={onChange} go={go} busy={busy} />}</div></div>}
    </div>
  );
}
function FieldsStep({ env, signers }: { env: EnvelopeDetailDto; signers: { id: string; name: string; step: number; color: ReturnType<typeof personColor> }[] }) {
  // Every visit to a document gets a new key, so an older cached copy can never hide its last save.
  const visit = (id: string) => ({ id, key: crypto.randomUUID() });
  const [current, setCurrent] = useState(() => visit(env.documents[0]!.id));
  const { data: doc, error, mutate } = useSWR([current.id, current.key, 'fields'], async ([id]): Promise<DocumentDetailDto> => { await pendingSaves.get(id); return api(`/documents/${id}`); }, { revalidateOnFocus: false, revalidateOnReconnect: false });
  if (error && !doc) return <div className="flex flex-1 flex-col items-center justify-center gap-4"><p>{errorMessage(error)}</p><Button variant="outline" onClick={() => void mutate()}>Try again</Button></div>;
  if (!doc) return <div className="min-h-0 flex-1"><EditorSkeleton /></div>;
  const bar = env.documents.length > 1
    ? <select aria-label="Document" value={current.id} onChange={(e) => setCurrent(visit(e.target.value))} className="-ml-2 h-8 max-w-full rounded-lg border-0 bg-panel px-1 text-sm font-medium">{env.documents.map((x, i) => <option key={x.id} value={x.id}>{i + 1}. {x.name}</option>)}</select>
    : null;
  return <div className="min-h-0 flex-1"><Editor key={current.key} doc={doc} reload={() => mutate()} assign={{ path: `/envelopes/${env.id}/documents/${doc.id}/fields`, people: signers, bar, template: env.status === 'TEMPLATE' }} /></div>;
}
