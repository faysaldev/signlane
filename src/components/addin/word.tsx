'use client';
import type { AiReview, DocumentDetailDto, EnvelopeDetailDto, NegotiationDetailDto, ReviewRuleDto, SuggestionDto, UserDto } from '@/shared';
import { ArrowsLeftRightIcon, ListChecksIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import useSWR from 'swr';
import { VERDICT } from '@/components/app/verdict';
import { Button } from '@/components/ui/button';
import { api, ApiError, errorMessage, json, uploadFile } from '@/lib/api';
import { AddinFrame } from './frame';
import { type OfficeApi, openInBrowser, showInWord, suggestInWord, wordFile } from './office';

export function WordAddin() { return <AddinFrame app="WORD">{(o, me) => <Contract o={o} me={me} />}</AddinFrame>; }
function Contract({ o, me }: { o: OfficeApi; me: UserDto }) {
  const [busy, setBusy] = useState(''), [note, setNote] = useState<{ bad: boolean; text: string } | null>(null), [asked, setAsked] = useState<string | null>(null), { limits } = me.workspace.plan;
  const { data: rules } = useSWR<{ items: ReviewRuleDto[] }>('/review-rules', api), { data: found, error } = useSWR<SuggestionDto<'review'>>(asked ? `/ai/suggestions/${asked}` : null, api, { refreshInterval: (d) => (!d || d.status === 'WORKING' ? 1500 : 0) });
  const run = async (key: string, fn: () => Promise<string>) => { setBusy(key); setNote(null); try { const text = await fn(); setNote(text ? { bad: false, text } : null); } catch (e) { setNote({ bad: true, text: e instanceof ApiError ? errorMessage(e) : 'Word did not let us do that. Try again.' }); } setBusy(''); };
  const review = () => run('review', async () => { const d = await uploadFile<DocumentDetailDto>(await wordFile(o)); setAsked((await api<SuggestionDto>('/ai/documents', json({ documentId: d.id, kind: 'review' }))).id); return ''; });
  const negotiate = () => run('negotiate', async () => { openInBrowser(o, `/negotiations/${(await uploadFile<NegotiationDetailDto>(await wordFile(o), undefined, '/negotiations/file')).id}`); return 'The negotiation is ready. Invite the other side in the browser window we opened.'; });
  const send = () => run('send', async () => { const d = await uploadFile<DocumentDetailDto>(await wordFile(o)); openInBrowser(o, `/envelopes/${(await api<EnvelopeDetailDto>('/envelopes', json({ documentId: d.id }))).id}`); return 'Ready. Choose who signs in the browser window we opened.'; });
  const show = (x: AiReview['items'][number]) => run('show', async () => { if (!(await showInWord(x.quote))) throw new ApiError(0, 'GONE', 'These words are no longer in the document.'); return ''; });
  const use = (x: AiReview['items'][number]) => run('use', async () => { if (!(await suggestInWord(x.status === 'missing' ? null : x.quote, x.wording))) throw new ApiError(0, 'GONE', 'These words are no longer in the document.'); return 'Added as a tracked change. Accept or reject it in Word.'; });
  const working = !!asked && !error && (!found || found.status === 'WORKING'), items = found?.status === 'READY' || found?.status === 'ACCEPTED' ? found.result!.items : null, count = rules?.items.length;
  return <><section className="space-y-3"><h1 className="text-xl">This contract</h1>
    {note && <p role="status" className={`rounded-xl p-3 text-sm ${note.bad ? 'bg-danger-soft text-destructive' : 'bg-good-soft'}`}>{note.text}</p>}
    <div className="grid gap-2">
      {limits.ai > 0 && <Button disabled={!!busy || working || !count} onClick={() => void review()}><ListChecksIcon />{busy === 'review' || working ? 'Reading the contract' : 'Compare with our rules'}</Button>}
      {limits.proposals && <Button variant="outline" disabled={!!busy} onClick={() => void negotiate()}><ArrowsLeftRightIcon />{busy === 'negotiate' ? 'One moment' : 'Negotiate it'}</Button>}
      <Button variant="outline" disabled={!!busy} onClick={() => void send()}><PaperPlaneTiltIcon />{busy === 'send' ? 'One moment' : 'Send for signature'}</Button></div>
    <p className="text-xs text-muted-foreground">{limits.ai > 0 ? (count === 0 ? 'Your team has no rules yet. Write them on the Contracts page first.' : 'Comparing sends the contract to Anthropic, who makes the AI. Nothing changes here until you choose it.') : 'Comparing with your rules is part of the Business plan.'}</p></section>
    {(error || found?.status === 'FAILED') && <p role="alert" className="rounded-xl bg-danger-soft p-3 text-sm text-destructive">{found?.error ?? errorMessage(error)}</p>}
    {items && <section aria-label="What we found" className="space-y-3"><h2 className="text-base">{items.every((x) => x.status === 'ok') ? 'It follows every rule' : 'What differs from your rules'}</h2><ul className="space-y-3">{items.map((x, i) => <li key={i} className="space-y-2 rounded-2xl border bg-tile p-3 text-sm"><span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${VERDICT[x.status][1]}`}>{VERDICT[x.status][0]}</span><h3 className="text-sm font-medium">{x.title}</h3>{x.why && <p>{x.why}</p>}{x.wording && x.status !== 'ok' && <p className="whitespace-pre-line rounded-xl bg-panel p-3">{x.wording}</p>}<div className="flex flex-wrap gap-2">{x.status !== 'missing' && x.found && <Button size="sm" variant="ghost" disabled={!!busy} aria-label={`Show ${x.title}`} onClick={() => void show(x)}>Show it</Button>}{x.wording && x.status !== 'ok' && (x.status === 'missing' || x.found) && <Button size="sm" variant="outline" disabled={!!busy} aria-label={`Suggest this wording for ${x.title}`} onClick={() => void use(x)}>Suggest this wording</Button>}</div></li>)}</ul></section>}</>;
}
