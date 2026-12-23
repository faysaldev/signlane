'use client';
import { type SignatureDto, type SignatureKind, updateSignatureBody } from '@/shared';
import { PencilSimpleIcon, StarIcon, TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageFrame } from '@/components/app/shell';
import { Folder, SignaturePaper } from '@/components/art/folder';
import { SignatureImage } from '@/components/editor/field-view';
import { SignatureDialog } from '@/components/editor/signature-dialog';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, errorMessage, json } from '@/lib/api';
import { shortDate } from '@/lib/format';
import { useSignatures } from '@/lib/hooks';
const KIND: Record<SignatureKind, string> = { SIGNATURE: 'Signature', INITIALS: 'Initials', STAMP: 'Stamp', DRAWING: 'Drawing' };
const called = (s: SignatureDto) => s.name || `${KIND[s.kind].toLowerCase()} of ${shortDate(s.createdAt)}`;
function NameForm({ now, save }: { now: string; save: (name: string) => Promise<void> }) {
  const f = useZodForm(updateSignatureBody, async (body) => save(body.name ?? ''));
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Name" name="name" maxLength={40} autoComplete="off" placeholder="For example: Work" defaultValue={now} autoFocus error={f.errors.name} /><SubmitButton busy={f.busy}>Save name</SubmitButton></form>;
}
export default function SignaturesPage() {
  const { data, mutate } = useSignatures();
  const [adding, setAdding] = useState<SignatureKind | null>(null);
  const [removing, setRemoving] = useState<SignatureDto | null>(null), [naming, setNaming] = useState<SignatureDto | null>(null);
  async function change(s: SignatureDto, body: { name?: string; isDefault?: boolean }, said: string) { await api(`/signatures/${s.id}`, json(body, 'PATCH')); await mutate(); toast(said); }
  return (
    <PageFrame title="Signatures" action={<div className="flex gap-2"><Button variant="outline" className="max-md:hidden" onClick={() => setAdding('STAMP')}>Add stamp</Button><Button variant="outline" className="max-md:hidden" onClick={() => setAdding('INITIALS')}>Add initials</Button><Button onClick={() => setAdding('SIGNATURE')}>Add signature</Button></div>}>
      <div className="flex gap-2 md:hidden"><Button variant="outline" onClick={() => setAdding('INITIALS')}>Add initials</Button><Button variant="outline" onClick={() => setAdding('STAMP')}>Add stamp</Button></div>
      {data && !data.items.length && <div className="group flex flex-col items-center gap-4 rounded-card bg-tile px-6 py-16 text-center"><Folder tone="orange" papers={<SignaturePaper />} /><h2 className="text-xl">Add your first signature</h2><p className="text-sm text-muted-foreground">Draw it, type it or upload a photo.</p></div>}
      {!!data?.items.length && <p className="text-sm text-muted-foreground">Your default is used first when you add a signature, initials or a stamp to a document.</p>}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data?.items.map((s, i) => (
        <li key={s.id} className="stagger animate-enter rounded-card border bg-tile p-2" style={{ '--i': i } as React.CSSProperties}><div className="h-36 rounded-2xl paper bg-white p-6"><SignatureImage signature={s} /></div><div className="flex items-center justify-between gap-2 px-2 pt-2 text-sm"><span className="min-w-0"><span className="flex items-center gap-2"><span className="truncate font-medium">{s.name || KIND[s.kind]}</span>{s.isDefault && <span className="shrink-0 rounded-full bg-good-soft px-2 text-xs leading-5 text-good">Default</span>}</span><span className="block truncate text-xs text-muted-foreground">{s.name && `${KIND[s.kind]} · `}{shortDate(s.createdAt)}</span></span><span className="flex shrink-0">{!s.isDefault && s.kind !== 'DRAWING' && <button aria-label={`Make ${called(s)} the default`} title="Make it the default" className="rounded-lg p-2 text-muted-foreground hover:bg-well hover:text-foreground" onClick={() => void change(s, { isDefault: true }, `${s.name || KIND[s.kind]} is used first now.`).catch((e) => toast.error(errorMessage(e)))}><StarIcon size={17} /></button>}<button aria-label={`Name ${called(s)}`} title="Give it a name" className="rounded-lg p-2 text-muted-foreground hover:bg-well hover:text-foreground" onClick={() => setNaming(s)}><PencilSimpleIcon size={17} /></button><button aria-label={`Remove ${called(s)}`} className="rounded-lg p-2 text-muted-foreground hover:bg-well hover:text-destructive" onClick={() => setRemoving(s)}><TrashIcon size={17} /></button></span></div></li>
      ))}</ul>
      <SignatureDialog kind={adding ?? 'SIGNATURE'} open={!!adding} onOpenChange={(o) => !o && setAdding(null)} showSaved={false} onChoose={() => { setAdding(null); toast('Saved.'); }} />
      <Dialog open={!!naming} onOpenChange={(o) => !o && setNaming(null)}><DialogContent aria-describedby={undefined}><DialogTitle>Name this {naming ? KIND[naming.kind].toLowerCase() : 'signature'}</DialogTitle>{naming && <NameForm now={naming.name ?? ''} save={async (name) => { await change(naming, { name }, 'Name saved.'); setNaming(null); }} />}</DialogContent></Dialog>
      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}><DialogContent><DialogTitle>Remove this {removing ? KIND[removing.kind].toLowerCase() : 'signature'}?</DialogTitle><DialogDescription>You will not be able to add it to new documents. Documents that already use it keep it.</DialogDescription><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRemoving(null)}>Keep it</Button><Button variant="destructive" onClick={async () => { const s = removing!; setRemoving(null); try { await api(`/signatures/${s.id}`, { method: 'DELETE', body: {} }); } catch (e) { toast.error(errorMessage(e)); } void mutate(); }}>Remove</Button></div></DialogContent></Dialog>
    </PageFrame>
  );
}
