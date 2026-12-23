'use client';
import { askBody, type SignerMessageDto } from '@/shared';
import { ChatCircleDotsIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useState } from 'react';
import useSWR from 'swr';
import { FormProblem } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { api, errorMessage, json } from '@/lib/api';
import { useDate, useT } from '@/lib/lang';

type List = { items: SignerMessageDto[] };
/** Questions to the sender, about the page that is open. */
export function Ask({ id, sender, doc, page }: { id: string; sender: string; doc: { id: string; name: string }; page: number }) {
  const t = useT(), day = useDate(), [open, setOpen] = useState(false), key = `/sign/${id}/messages`;
  const { data, mutate } = useSWR<List>(key, api, { refreshInterval: 20_000, shouldRetryOnError: false }), all = data?.items ?? [];
  const [text, setText] = useState(''), [here, setHere] = useState(true), [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [sent, setSent] = useState(false);
  async function send() {
    const body = askBody.safeParse({ text, ...(here ? { documentId: doc.id, page } : {}) });
    if (!body.success) return setProblem(t(body.error.issues[0]!.message));
    setBusy(true); setProblem('');
    try { await mutate(await api<List>(key, json(body.data)), { revalidate: false }); setText(''); setSent(true); } catch (e) { setProblem(t(errorMessage(e))); }
    setBusy(false);
  }
  return <>
    <button onClick={() => { setSent(false); setOpen(true); }} className="relative flex h-10 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm hover:bg-segment"><ChatCircleDotsIcon size={20} /><span className="max-lg:sr-only">{t(all.length ? 'Questions' : 'Ask a question')}</span>{all.at(-1)?.fromSender && <span aria-hidden className="absolute left-6 top-2 size-2 rounded-full bg-primary ring-2 ring-panel" />}</button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85dvh] overflow-y-auto">
      <DialogTitle>{t('Ask a question')}</DialogTitle><DialogDescription>{t('Only you and {sender} can see this.', { sender })}</DialogDescription>
      {all.length > 0 && <ul className="space-y-3">{all.map((m) => <li key={m.id} className={cn('rounded-2xl p-3', m.fromSender ? 'ml-6 bg-good-soft' : 'mr-6 border')}><p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">{m.fromSender ? m.name : t('You')}</span> · {day(m.createdAt)}{m.document && !m.fromSender && ` · ${m.page ? t('Page {page} of {name}', { page: m.page, name: m.document.name }) : m.document.name}`}</p><p className="mt-1 whitespace-pre-line break-words text-sm">{m.text}</p></li>)}</ul>}
      {sent && <p role="status" className="animate-enter text-sm text-muted-foreground">{t('We emailed {sender}. The answer shows up here and in your email.', { sender })}</p>}
      <form noValidate className="space-y-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <FormProblem>{problem}</FormProblem>
        <div className="space-y-2"><Label htmlFor="question">{t('Your question')}</Label><textarea id="question" rows={3} maxLength={1000} value={text} onChange={(e) => { setText(e.target.value); setSent(false); }} className="w-full rounded-lg border border-input bg-panel px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50" /></div>
        <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={here} onChange={(e) => setHere(e.target.checked)} className="size-4 shrink-0 accent-[#5c8514]" />{t('Page {page} of {name}', { page, name: doc.name })}</label>
        <Button type="submit" className="w-full" disabled={busy}>{t(busy ? 'One moment' : 'Send question')}</Button>
      </form>
    </DialogContent></Dialog>
  </>;
}
