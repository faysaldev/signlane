'use client';
import type { SignatureDto, SignatureKind } from '@/shared';
import { TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageFrame } from '@/components/app/shell';
import { Folder, SignaturePaper } from '@/components/art/folder';
import { SignatureImage } from '@/components/editor/field-view';
import { SignatureDialog } from '@/components/editor/signature-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, errorMessage } from '@/lib/api';
import { shortDate } from '@/lib/format';
import { useSignatures } from '@/lib/hooks';
const KIND: Record<SignatureKind, string> = { SIGNATURE: 'Signature', INITIALS: 'Initials', STAMP: 'Stamp', DRAWING: 'Drawing' };
export default function SignaturesPage() {
  const { data, mutate } = useSignatures();
  const [adding, setAdding] = useState<SignatureKind | null>(null);
  const [removing, setRemoving] = useState<SignatureDto | null>(null);
  return (
    <PageFrame title="Signatures" action={<div className="flex gap-2"><Button variant="outline" className="max-md:hidden" onClick={() => setAdding('STAMP')}>Add stamp</Button><Button variant="outline" className="max-md:hidden" onClick={() => setAdding('INITIALS')}>Add initials</Button><Button onClick={() => setAdding('SIGNATURE')}>Add signature</Button></div>}>
      <div className="flex gap-2 md:hidden"><Button variant="outline" onClick={() => setAdding('INITIALS')}>Add initials</Button><Button variant="outline" onClick={() => setAdding('STAMP')}>Add stamp</Button></div>
      {data && !data.items.length && <div className="group flex flex-col items-center gap-4 rounded-card bg-tile px-6 py-16 text-center"><Folder tone="orange" papers={<SignaturePaper />} /><h2 className="text-xl">Add your first signature</h2><p className="text-sm text-muted-foreground">Draw it, type it or upload a photo.</p></div>}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data?.items.map((s, i) => (
        <li key={s.id} className="stagger animate-enter rounded-card border bg-tile p-2" style={{ '--i': i } as React.CSSProperties}><div className="h-36 rounded-2xl paper bg-white p-6"><SignatureImage signature={s} /></div><div className="flex items-center justify-between px-2 pt-2 text-sm"><span>{KIND[s.kind]}<span className="text-muted-foreground"> · {shortDate(s.createdAt)}</span></span><button aria-label={`Remove ${KIND[s.kind].toLowerCase()} of ${shortDate(s.createdAt)}`} className="rounded-lg p-2 text-muted-foreground hover:bg-well hover:text-destructive" onClick={() => setRemoving(s)}><TrashIcon size={17} /></button></div></li>
      ))}</ul>
      <SignatureDialog kind={adding ?? 'SIGNATURE'} open={!!adding} onOpenChange={(o) => !o && setAdding(null)} showSaved={false} onChoose={() => { setAdding(null); toast('Saved.'); }} />
      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}><DialogContent><DialogTitle>Remove this {removing ? KIND[removing.kind].toLowerCase() : 'signature'}?</DialogTitle><DialogDescription>You will not be able to add it to new documents. Documents that already use it keep it.</DialogDescription><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRemoving(null)}>Keep it</Button><Button variant="destructive" onClick={async () => { const s = removing!; setRemoving(null); try { await api(`/signatures/${s.id}`, { method: 'DELETE', body: {} }); } catch (e) { toast.error(errorMessage(e)); } void mutate(); }}>Remove</Button></div></DialogContent></Dialog>
    </PageFrame>
  );
}
