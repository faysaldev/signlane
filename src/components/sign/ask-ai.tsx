'use client';
import { type AiAnswer, type AiSummary, type Quoted, signerAiBody, type SignerAiDto } from '@/shared';
import { SparkleIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { FormProblem } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, errorMessage, json } from '@/lib/api';
import { useLang, useT } from '@/lib/lang';

/** Answers from the AI, each with the words of the document it comes from. */
export function AskAi({ id, sender, doc, show }: { id: string; sender: string; doc: { id: string; name: string }; show: (page: number) => void }) {
  const t = useT(), language = useLang(), [open, setOpen] = useState(false), key = `/sign/${id}/ai`, [text, setText] = useState(''), [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), end = useRef<HTMLDivElement>(null);
  const { data, mutate } = useSWR<SignerAiDto>(open ? key : null, api, { refreshInterval: (d) => (d?.items.some((x) => x.status === 'WORKING') ? 1500 : 0) });
  const items = data?.items.filter((x) => x.documentId === doc.id) ?? [], working = !!data?.items.some((x) => x.status === 'WORKING'), summed = items.some((x) => x.kind === 'summary' && x.status !== 'FAILED');
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [items.length, working]);
  async function ask(question: string | null) {
    const body = signerAiBody.safeParse({ documentId: doc.id, question, language });
    if (!body.success) return setProblem(t(body.error.issues[0]!.message));
    setBusy(true); setProblem('');
    try { await mutate(await api<SignerAiDto>(key, json(body.data)), { revalidate: false }); setText(''); } catch (e) { setProblem(t(errorMessage(e))); }
    setBusy(false);
  }
  const source = (q: Quoted, i: number) => <li key={i}>{q.found ? <button className="rounded text-left text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => { setOpen(false); show(q.page!); }}>{t('Page {page}: “{quote}”', { page: q.page!, quote: q.quote })}</button> : <p className="text-xs text-warn">{t('We could not find these words in the document. Check this one yourself.')}</p>}</li>;
  return <>
    <button onClick={() => setOpen(true)} aria-label={t('Ask about this document')} className="flex h-10 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm hover:bg-segment"><SparkleIcon size={20} /><span className="max-lg:hidden">{t('Ask about this document')}</span></button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="flex max-h-[88dvh] flex-col overflow-hidden sm:max-w-xl">
      <DialogTitle>{t('Ask about this document')}</DialogTitle><DialogDescription>{t('An AI helper reads the document for you. It makes mistakes and does not give legal advice, so check the words it shows you.')}</DialogDescription>
      <div tabIndex={0} role="group" aria-label={doc.name} aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        {items.map((x) => <div key={x.id} className="animate-enter space-y-2 rounded-2xl border bg-tile p-4 text-sm"><p className="font-medium">{x.question ?? t('Summary')}</p>
          {x.status === 'WORKING' ? <><p className="text-muted-foreground">{t('Reading the document. This can take a minute.')}</p><div className="h-3 w-3/4 animate-pulse rounded-full bg-segment" /></>
            : x.status === 'FAILED' ? <p className="text-destructive">{t('The AI helper cannot answer right now. Ask the sender instead.')}</p>
            : x.kind === 'summary' ? <><p className="whitespace-pre-line leading-6">{(x.result as AiSummary).summary}</p><ul className="space-y-3">{(x.result as AiSummary).points.map((p, i) => <li key={i}>{p.text}<ul>{source(p, 0)}</ul></li>)}</ul></>
            : (x.result as AiAnswer).answered ? <><p className="whitespace-pre-line leading-6">{(x.result as AiAnswer).answer}</p><ul className="space-y-1">{(x.result as AiAnswer).passages.map(source)}</ul></> : <p>{t('We could not find an answer in this document. Ask {sender} instead.', { sender })}</p>}
        </div>)}
        {data && !summed && <Button variant="outline" disabled={busy || working} onClick={() => void ask(null)}><SparkleIcon />{t('Sum it up')}</Button>}<div ref={end} />
      </div>
      <form noValidate className="space-y-2" onSubmit={(e) => { e.preventDefault(); void ask(text); }}><FormProblem>{problem}</FormProblem>
        <div className="flex gap-2"><Input aria-label={t('Your question')} placeholder={t('For example: How can I end this?')} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} className="h-11 flex-1 text-base md:text-base" /><Button type="submit" size="lg" disabled={busy || working || !data?.left}>{t('Ask')}</Button></div>
        {data && data.left <= 5 && <p className="text-xs text-muted-foreground">{t('Questions left: {count}', { count: data.left })}</p>}</form>
    </DialogContent></Dialog>
  </>;
}
