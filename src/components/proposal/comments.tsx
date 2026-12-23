'use client';
import { type Block, type CommentDto, type ProposalDetailDto, type RichText, sectionTitle, textHtml, type TextNode } from '@/shared';
import { ChatCircleIcon, CheckIcon, XIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { Loading, LoadError, Switch, useCan } from '@/components/app/parts';
import { Avatar } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { api, errorMessage, json } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useMe, useTeam } from '@/lib/hooks';
import { BLOCK_NAME } from './blocks';
import { RichTextEdit } from './rich-text';
import { themeStyle } from './view';

export type Target = { blockId: string; suggest: boolean } | null;
const all = (blocks: Block[]): Block[] => blocks.flatMap((b) => (b.type === 'columns' ? [b, ...(b.columns.flat() as Block[])] : [b]));
const words = (n: TextNode): string => (n.text ?? '') + (n.content ?? []).map(words).join(' ');
export function nameOfBlock(blocks: Block[], id: string): string {
  const b = all(blocks).find((x) => x.id === id);
  if (!b) return 'A part that was removed';
  const t = b.type === 'text' ? sectionTitle([b], -1) || '' : b.type === 'pricing' || b.type === 'video' || b.type === 'embed' || b.type === 'calculator' ? b.title : '';
  const text = b.type === 'text' && t === 'Page 0' ? words(b.doc as TextNode).trim() : t;
  return text ? (text.length > 48 ? `${text.slice(0, 48)}…` : text) : BLOCK_NAME[b.type];
}
export const useComments = (id: string) => useSWR<{ items: CommentDto[] }>(`/proposals/${id}/comments`, api, { refreshInterval: 10_000 });
const area = 'field-sizing-content min-h-20 w-full resize-none rounded-xl border border-input bg-panel px-3 py-2.5 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50';

/** A text box that offers the names of the team after an @. */
function Compose({ label, placeholder, busy, submit, children, team = true, autoFocus }: { label: string; placeholder: string; busy: boolean; submit: (body: string, mentions: string[]) => Promise<boolean>; children?: React.ReactNode; team?: boolean; autoFocus?: boolean }) {
  const [text, setText] = useState(''), box = useRef<HTMLTextAreaElement>(null), me = useMe().data, people = (useTeam(team).data?.members ?? []).filter((m) => m.userId !== me?.id), [caret, setCaret] = useState(0);
  const at = /(?:^|\s)@([^\s@]{0,30})$/.exec(text.slice(0, caret)), found = at && team ? people.filter((m) => m.name.toLowerCase().includes(at[1]!.toLowerCase())).slice(0, 5) : [];
  const pick = (name: string) => { const from = caret - at![1]!.length, next = `${text.slice(0, from)}${name} ${text.slice(caret)}`; setText(next); const to = from + name.length + 1; setCaret(to); requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(to, to); }); };
  const go = async () => { if (await submit(text.trim(), people.filter((m) => text.includes(`@${m.name}`)).map((m) => m.userId))) setText(''); };
  return <div className="space-y-2"><textarea ref={box} aria-label={label} placeholder={placeholder} maxLength={4000} autoFocus={autoFocus} value={text} onChange={(e) => { setText(e.target.value); setCaret(e.target.selectionStart); }} onSelect={(e) => setCaret(e.currentTarget.selectionStart)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && text.trim()) { e.preventDefault(); void go(); } }} className={area} />
    {found.length > 0 && <ul aria-label="Mention someone" className="animate-enter rounded-xl border bg-raised p-1 shadow-soft">{found.map((m) => <li key={m.userId}><button type="button" onClick={() => pick(m.name)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-segment"><Avatar name={m.name} className="size-6 text-[10px]" />{m.name}</button></li>)}</ul>}
    {children}<div className="flex justify-end"><Button size="sm" disabled={!text.trim() || busy} onClick={go}>Send</Button></div></div>;
}
export function Comments({ p, blocks, variables, target, setTarget, before, onApplied }: { p: ProposalDetailDto; blocks: Block[]; variables: Record<string, string>; target: Target; setTarget: (t: Target) => void; /** Saves open changes before a suggestion is applied, and gives the state to apply it to. */ before: () => Promise<number>; onApplied: () => Promise<void> }) {
  const { data, error, mutate } = useComments(p.id), [busy, setBusy] = useState(false), [open, setOpen] = useState(true), [toClient, setToClient] = useState(false), [replying, setReplying] = useState<string | null>(null), may = useCan('send'), live = !!p.liveVersion && p.mine && may;
  const run = async (fn: () => Promise<{ items: CommentDto[] }>, done?: string): Promise<boolean> => { setBusy(true); try { await mutate(await fn(), { revalidate: false }); if (done) toast(done); return true; } catch (e) { toast.error(errorMessage(e)); return false; } finally { setBusy(false); } };
  const post = (body: object, done?: string) => run(() => api(`/proposals/${p.id}/comments`, json(body)), done);
  const judge = (c: CommentDto, state: 'ACCEPTED' | 'REJECTED' | 'RESOLVED' | 'OPEN') => run(async () => { const revision = state === 'ACCEPTED' ? await before() : undefined, r = await api<{ items: CommentDto[] }>(`/proposals/${p.id}/comments/${c.id}`, json({ state, revision }, 'PATCH')); if (state === 'ACCEPTED') await onApplied(); return r; }, state === 'ACCEPTED' ? 'The change is in the text now.' : undefined);
  const items = data?.items ?? [], threads = items.filter((c) => !c.parentId && (c.state === 'OPEN') === open).reverse(), count = items.filter((c) => !c.parentId && c.state === 'OPEN').length, block = target && all(blocks).find((b) => b.id === target.blockId);
  return (
    <div className="space-y-5">
      {may && <div className="space-y-3">
        {target && <p className="flex items-center justify-between gap-2 rounded-xl bg-segment px-3 py-2 text-sm"><span className="min-w-0 truncate">About “{nameOfBlock(blocks, target.blockId)}”</span><button type="button" aria-label="Comment on the whole proposal instead" onClick={() => setTarget(null)} className="rounded-lg p-1 hover:bg-raised"><XIcon size={14} /></button></p>}
        {target?.suggest && block?.type === 'text' ? <Suggest key={block.id} doc={block.doc} busy={busy} send={async (suggestion, body) => { if (await post({ suggestion, body, blockId: block.id }, 'Your suggestion was sent.')) setTarget(null); }} />
          : <Compose key={target?.blockId ?? 'all'} autoFocus={!!target} busy={busy} label="New comment" placeholder={toClient && live ? `Write to ${p.client.name}` : 'Write a note. Type @ to mention someone'} team={!(toClient && live)} submit={(body, mentions) => post({ body, mentions, blockId: target?.blockId ?? null, internal: !(toClient && live) }).then((ok) => { if (ok) setTarget(null); return ok; })}>
            {live && <Switch checked={toClient} onChange={(e) => setToClient(e.target.checked)}>Send to {p.client.name || 'the client'}</Switch>}</Compose>}
      </div>}
      {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading rows={2} /> : <>
        {items.length > 0 && <div role="group" aria-label="Which comments" className="flex w-fit rounded-xl bg-segment p-1 text-sm">{[true, false].map((o) => <button key={String(o)} type="button" aria-pressed={open === o} onClick={() => setOpen(o)} className={cn('h-8 rounded-lg px-3', open === o ? 'bg-raised shadow-soft' : 'text-menu')}>{o ? `Open ${count}` : 'Done'}</button>)}</div>}
        {!threads.length && <p className="py-4 text-center text-sm text-muted-foreground">{open ? 'No open comments. Notes to your team are never shown to the client.' : 'Nothing here yet.'}</p>}
        <ul className="space-y-3">{threads.map((c) => <li key={c.id} className={cn('animate-enter space-y-3 rounded-2xl border p-4', c.internal ? 'bg-tile' : 'bg-panel')}>
          {c.blockId && <p className="truncate text-xs text-muted-foreground">About “{nameOfBlock(blocks, c.blockId)}”</p>}
          <Comment c={c} variables={variables} theme={p} />
          {items.filter((x) => x.parentId === c.id).map((r) => <Comment key={r.id} c={r} variables={variables} theme={p} />)}
          {may && <div className="flex flex-wrap gap-2">
            {c.suggestion && c.state === 'OPEN' && p.mine && <><Button size="sm" disabled={busy || (p.status !== 'DRAFT' && p.status !== 'TEMPLATE')} onClick={() => void judge(c, 'ACCEPTED')}><CheckIcon />Accept</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => void judge(c, 'REJECTED')}>Turn down</Button></>}
            {c.suggestion && c.state !== 'OPEN' && <span className="text-sm text-menu">{c.state === 'ACCEPTED' ? 'Accepted' : 'Turned down'}</span>}
            {!c.suggestion && (p.mine || c.mine) && <Button size="sm" variant="outline" disabled={busy} onClick={() => void judge(c, c.state === 'OPEN' ? 'RESOLVED' : 'OPEN')}>{c.state === 'OPEN' ? 'Mark as done' : 'Open again'}</Button>}
            {(c.internal || p.mine) && <Button size="sm" variant="ghost" aria-expanded={replying === c.id} onClick={() => setReplying(replying === c.id ? null : c.id)}><ChatCircleIcon />Reply</Button>}</div>}
          {replying === c.id && <Compose autoFocus busy={busy} team={c.internal} label={`Reply to ${c.author}`} placeholder={c.internal ? 'Reply to your team' : `Your answer is emailed to ${c.client ? c.author : 'the client'}`} submit={async (body, mentions) => { const ok = await post({ body, mentions, parentId: c.id }); if (ok) setReplying(null); return ok; }} />}
        </li>)}</ul></>}
    </div>
  );
}
function Comment({ c, variables, theme }: { c: CommentDto; variables: Record<string, string>; theme: ProposalDetailDto }) {
  return <div className="flex gap-3"><Avatar name={c.author} className={cn('size-8', c.client && 'bg-[#9A3B12]')} /><div className="min-w-0 flex-1 space-y-1 text-sm"><p className="flex flex-wrap items-baseline gap-x-2"><span className="font-medium">{c.author}</span><span className="text-xs text-muted-foreground">{[c.client ? 'Client' : !c.internal && 'Sent to the client', timeAgo(c.createdAt)].filter(Boolean).join(' · ')}</span></p>{c.body && <p className="whitespace-pre-wrap break-words">{c.body}</p>}{c.suggestion && <div className="rounded-xl border bg-panel p-3"><p className="mb-1 text-xs text-muted-foreground">Suggested text</p><div className="pp !text-sm" style={themeStyle(theme.content.theme)} dangerouslySetInnerHTML={{ __html: textHtml(c.suggestion as { content: TextNode[] }, variables) }} /></div>}</div></div>;
}
function Suggest({ doc, busy, send }: { doc: RichText; busy: boolean; send: (d: RichText, note: string) => Promise<void> }) {
  const [next, setNext] = useState(doc), [note, setNote] = useState('');
  return <div className="space-y-3 rounded-2xl border bg-panel p-4"><p className="text-sm font-medium">Suggest a change</p><div className="pp !text-sm"><RichTextEdit autoFocus minimal docked value={doc} label="Suggested text" onChange={setNext} /></div><textarea aria-label="Why (optional)" placeholder="Why (optional)" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className={cn(area, 'min-h-10')} /><div className="flex justify-end"><Button size="sm" disabled={busy || next === doc} onClick={() => void send(next, note.trim())}>Send suggestion</Button></div></div>;
}
