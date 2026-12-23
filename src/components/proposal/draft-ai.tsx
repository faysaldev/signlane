'use client';
import { money, percent, qty, aiProposalBody, type AiProposal, type Block, headingDoc, type ProposalDetailDto, type SuggestionDto } from '@/shared';
import { SparkleIcon } from '@phosphor-icons/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import useSWR from 'swr';
import { useAi } from '@/components/app/ai';
import { SelectField, Switch } from '@/components/app/parts';
import { FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { api, errorMessage, json } from '@/lib/api';
import { refreshProposals } from '@/lib/hooks';

const blocksOf = (p: AiProposal): Block[] => p.sections.map((x) => { const doc = headingDoc(2, x.heading, ...x.paragraphs); if (x.bullets.length) doc.content.push({ type: 'bulletList', content: x.bullets.map((text) => ({ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })) }); return { id: crypto.randomUUID(), type: 'text', doc }; });
const priceBlock = (p: AiProposal): Block[] => (p.lines?.length ? [{ id: crypto.randomUUID(), type: 'pricing', title: 'Your investment', items: p.lines.map((l) => l.item), discount: 0 }] : []);
export function DraftWithAi() {
  const on = useAi(), [open, setOpen] = useState(false);
  if (!on) return null;
  return <><Button variant="outline" onClick={() => setOpen(true)}><SparkleIcon /><span className="max-sm:sr-only">Draft with AI</span></Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl"><DialogTitle>Draft with AI</DialogTitle><DialogDescription>Paste the notes of your call, or say what you offer and to whom. You read the draft first, then change what you like.</DialogDescription>{open && <Draft />}</DialogContent></Dialog></>;
}
function Draft() {
  const router = useRouter(), [id, setId] = useState(''), [about, setAbout] = useState(''), [tone, setTone] = useState('friendly'), [prices, setPrices] = useState(true), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const { data: x } = useSWR<SuggestionDto<'proposal'>>(id ? `/ai/suggestions/${id}` : null, api, { refreshInterval: (d) => (!d || d.status === 'WORKING' ? 1500 : 0) });
  const { data: products } = useSWR<{ items: object[] }>('/products', api), hasProducts = !!products?.items.length;
  const f = useZodForm(aiProposalBody, async (body) => setId((await api<SuggestionDto>('/ai/proposal', json(body))).id), () => ({ prices: hasProducts && prices }));
  async function use() {
    setBusy(true); setProblem('');
    try {
      const p = await api<ProposalDetailDto>('/proposals', json({ title: x!.result!.title || 'New proposal' }));
      await api(`/proposals/${p.id}`, json({ revision: p.revision, content: { ...p.content, ...(x!.result!.lines?.length ? { currency: x!.result!.currency! } : {}), blocks: [...blocksOf(x!.result!), ...priceBlock(x!.result!)] } }, 'PUT'));
      await api(`/ai/suggestions/${id}/decide`, json({ accepted: true })).catch(() => {});
      void refreshProposals(); router.push(`/proposals/${p.id}`);
    } catch (e) { setProblem(errorMessage(e)); setBusy(false); }
  }
  if (id && x?.status !== 'FAILED') {
    if (!x?.result) return <div role="status" className="space-y-3"><p className="text-sm text-muted-foreground">Writing your draft. This can take a minute.</p>{[40, 96, 100, 84, 92, 60].map((w, i) => <div key={i} className="h-4 animate-pulse rounded-full bg-segment" style={{ width: `${w}%` }} />)}</div>;
    return <div className="animate-enter space-y-4"><div tabIndex={0} role="group" aria-label="The draft" className="max-h-[50dvh] space-y-4 overflow-y-auto rounded-2xl border bg-tile p-5 text-sm leading-6 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"><h3 className="text-xl">{x.result.title}</h3>{x.result.sections.map((y, i) => <section key={i} className="space-y-2"><h4 className="text-base font-medium">{y.heading}</h4>{y.paragraphs.map((p, n) => <p key={n}>{p}</p>)}{y.bullets.length > 0 && <ul className="list-disc space-y-1 pl-5">{y.bullets.map((b, n) => <li key={n}>{b}</li>)}</ul>}</section>)}
        {!!x.result.lines?.length && <section className="space-y-2"><h4 className="text-base font-medium">Prices from your catalogue</h4><ul className="divide-y">{x.result.lines.map(({ item: l, asked }) => <li key={l.id} className="py-2"><div className="flex justify-between gap-4"><span className="min-w-0">{l.name}<span className="text-muted-foreground"> × {qty(l.quantity)}{l.optional && ', optional'}</span></span><span className="shrink-0 tabular-nums">{money(l.price, x.result!.currency!)}{l.every !== 'once' && ` per ${l.every}`}</span></div>{l.discount > 0 && <p className="text-xs text-muted-foreground">{percent(l.discount)} discount</p>}{asked !== null && <p className="text-xs text-warn">The notes say {percent(asked)}. Your team allows at most {percent(x.result!.maxDiscount!)}, so that is used.</p>}</li>)}</ul></section>}</div>
      <p className="text-xs text-muted-foreground">AI makes mistakes. {x.result.lines ? 'Check facts, promises, products and quantities.' : 'Check facts and promises, and add your prices yourself.'}</p><FormProblem>{problem}</FormProblem><div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => { void api(`/ai/suggestions/${id}/decide`, json({ accepted: false })).catch(() => {}); setId(''); }}>Change what I wrote</Button><Button disabled={busy} onClick={() => void use()}>{busy ? 'One moment' : 'Use this draft'}</Button></div></div>;
  }
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message ?? (x?.status === 'FAILED' ? (x.error ?? 'That did not work. Try again.') : undefined)}</FormProblem><div className="space-y-2"><Label htmlFor="about">What is it about?</Label><textarea id="about" name="about" rows={8} maxLength={12000} value={about} onChange={(e) => setAbout(e.target.value)} aria-invalid={!!f.errors.about} aria-describedby={f.errors.about ? 'about-note' : undefined} placeholder="For example: A new website for a dental practice with two locations. Includes online booking, photos and a year of support. They want to open the second practice in May." className="w-full rounded-lg border border-input bg-panel px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50" />{f.errors.about && <p id="about-note" className="text-sm text-destructive">{f.errors.about}</p>}</div>
    <SelectField label="Tone" name="tone" className="sm:max-w-xs" value={tone} onChange={(e) => setTone(e.target.value)}><option value="friendly">Friendly</option><option value="formal">Formal</option><option value="short">Short and direct</option></SelectField>{hasProducts && <Switch checked={prices} onChange={(e) => setPrices(e.target.checked)}>Add prices from the catalogue</Switch>}<SubmitButton busy={f.busy}>Write a draft</SubmitButton></form>;
}
