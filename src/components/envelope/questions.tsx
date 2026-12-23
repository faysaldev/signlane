'use client';
import { type EnvelopeDetailDto, type SignerMessageDto } from '@/shared';
import { PaperPlaneRightIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { Button } from '@/components/ui/button';
import { api, errorMessage, json } from '@/lib/api';
import { dateTime } from '@/lib/format';

type List = { items: SignerMessageDto[] };
/** What signers asked. Each thread is between one signer and the team. */
export function Questions({ env, canAnswer }: { env: EnvelopeDetailDto; canAnswer: boolean }) {
  const key = `/envelopes/${env.id}/messages`, { data, mutate } = useSWR<List>(key, api, { refreshInterval: env.status === 'SENT' ? 15_000 : 0 });
  const threads = new Map<string, SignerMessageDto[]>();
  for (const m of data?.items ?? []) { const k = `${m.recipientId}:${m.email}`; threads.set(k, [...(threads.get(k) ?? []), m]); }
  if (!threads.size) return null;
  return <section className="space-y-4"><h2 className="text-2xl">Questions</h2><ul className="space-y-3">{[...threads].map(([k, all]) => {
    const asker = all.find((m) => !m.fromSender)!, r = env.recipients.find((x) => x.id === asker.recipientId);
    return <li key={k} className="animate-enter space-y-4 rounded-card border bg-tile p-4">
      <ul className="space-y-3">{all.map((m) => <li key={m.id} className={m.fromSender ? 'ml-6 rounded-2xl bg-good-soft p-3' : 'rounded-2xl border bg-panel p-3'}><p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">{m.name}</span> · {dateTime(m.createdAt)}{!m.fromSender && m.document && ` · ${m.document.name}${m.page ? `, page ${m.page}` : ''}`}</p><p className="mt-1 whitespace-pre-line break-words text-sm">{m.text}</p></li>)}</ul>
      {canAnswer && r && (r.email === asker.email || (r.groupId && r.status !== 'COMPLETED')) && <Answer name={asker.name} send={async (text) => { await mutate(await api<List>(key, json({ messageId: asker.id, text })), { revalidate: false }); toast(`We emailed your answer to ${asker.name}.`); }} />}
    </li>; })}</ul></section>;
}
function Answer({ name, send }: { name: string; send: (text: string) => Promise<void> }) {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false);
  return <form className="flex items-end gap-2" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await send(text); setText(''); } catch (x) { toast.error(errorMessage(x)); } setBusy(false); }}>
    <textarea rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} aria-label={`Answer ${name}`} placeholder="Write an answer. Only this person sees it" className="min-w-0 flex-1 rounded-lg border border-input bg-panel px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm" />
    <Button disabled={busy || !text.trim()} aria-label="Send answer"><PaperPlaneRightIcon /><span className="max-sm:hidden">{busy ? 'Sending' : 'Answer'}</span></Button>
  </form>;
}
