'use client';
import { type WebFormDto, webFormBody } from '@/shared';
import { ArrowSquareOutIcon, CopyIcon, TrashIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { Confirm, copyText, Empty, LoadError, Loading, nth, SelectField, Switch, Upgrade, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, errorMessage, json } from '@/lib/api';
import { plural } from '@/lib/format';
import { useEnvelopes } from '@/lib/hooks';

export default function FormsPage() {
  const on = useFeature('webForms'), { data, error, mutate } = useSWR<{ items: WebFormDto[] }>('/forms', api, { refreshInterval: 10_000 }); // people sign while this page is open
  const [adding, setAdding] = useState(false), [removing, setRemoving] = useState<WebFormDto | null>(null);
  const link = (f: WebFormDto) => `${window.location.origin}/f/${f.slug}`;
  return (
    <PageFrame title="Public forms" action={on && <Button onClick={() => setAdding(true)}>New form</Button>}>
      {!on && <Upgrade feature="webForms" />}
      {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? on && <Loading rows={2} />
        : !data.items.length ? on && <Empty title="One link that anyone can sign" text="Turn a template into a page you can link to. Each visitor gets their own copy to sign."><Button onClick={() => setAdding(true)}>New form</Button></Empty>
        : <ul className="grid gap-4 xl:grid-cols-2">{data.items.map((f, i) => (
          <li key={f.id} style={nth(i)} className="stagger animate-enter space-y-4 rounded-card border bg-tile p-5">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate text-lg">{f.title}</h2><p className="truncate text-sm text-muted-foreground">{f.templateTitle} · {f.maxUses ? `${f.uses} of ${f.maxUses} used` : `${plural(f.uses, 'person', 'people')} so far`}</p></div>
              <Switch checked={f.active} aria-label={`${f.title} is open`} onChange={async (e) => { try { await api(`/forms/${f.id}`, json({ active: e.target.checked }, 'PATCH')); await mutate(); } catch (x) { toast.error(errorMessage(x)); } }}>{f.active ? 'Open' : 'Closed'}</Switch></div>
            <p className="truncate rounded-xl bg-panel px-3 py-2 font-mono text-xs">/f/{f.slug}</p>
            <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => void copyText(link(f), 'Link copied.')} aria-label={`Copy link of ${f.title}`}><CopyIcon />Copy link</Button><Button size="sm" variant="outline" asChild><a href={`/f/${f.slug}`} target="_blank" rel="noopener"><ArrowSquareOutIcon />Open</a></Button><Button size="sm" variant="ghost" onClick={() => setRemoving(f)} aria-label={`Delete ${f.title}`}><TrashIcon />Delete</Button></div>
          </li>))}</ul>}
      <Dialog open={adding} onOpenChange={setAdding}><DialogContent><DialogTitle>New form</DialogTitle><DialogDescription>Visitors enter their name and email, and get a private link to sign.</DialogDescription><NewForm done={async () => { await mutate(); setAdding(false); }} /></DialogContent></Dialog>
      <Confirm open={!!removing} onClose={() => setRemoving(null)} title="Delete this form?" text="The link stops working. Everything people already signed stays." yes="Delete form" act={async () => { await api(`/forms/${removing!.id}`, json({}, 'DELETE')); await mutate(); }} />
    </PageFrame>
  );
}
function NewForm({ done }: { done: () => Promise<void> }) {
  const templates = useEnvelopes({ template: 1, pageSize: 100 }).data?.items, [template, setTemplate] = useState(''), [title, setTitle] = useState(''), [max, setMax] = useState('');
  const f = useZodForm(webFormBody, async (body) => { await api('/forms', json(body)); await done(); toast('Form is open.'); }, () => ({ templateId: template, title, maxUses: max ? Number(max) : null }));
  if (templates && !templates.length) return <div className="space-y-4"><p className="text-sm">You need a template first, with one role left open for the visitor.</p><Button asChild><Link href="/templates">Go to templates</Link></Button></div>;
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message ?? (f.errors.templateId && 'Choose a template.')}</FormProblem><SelectField label="Template" value={template} onChange={(e) => { setTemplate(e.target.value); if (!title) setTitle(templates!.find((t) => t.id === e.target.value)!.title); }}><option value="" disabled>Choose a template</option>{templates?.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</SelectField>
    <FormField label="Title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} error={f.errors.title} /><FormField label="Text above the form (optional)" name="intro" maxLength={500} error={f.errors.intro} /><FormField label="Close after this many people (optional)" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))} error={f.errors.maxUses} /><SubmitButton busy={f.busy}>Create form</SubmitButton></form>;
}
