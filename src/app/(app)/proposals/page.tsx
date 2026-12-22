'use client';
import { money, type ProposalDetailDto, type ProposalDto, type ProposalListDto } from '@/shared';
import { CopyIcon, DotsThreeIcon, PencilSimpleIcon, PresentationIcon, TrashIcon, UsersIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useDeferredValue, useState } from 'react';
import { toast } from 'sonner';
import { CardFace, cardClass } from '@/components/app/doc-card';
import { bodyRow, Confirm, Empty, headRow, LoadError, Loading, nth, Pager, Tabs, Upgrade, useCan, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { DraftWithAi } from '@/components/proposal/draft-ai';
import { Now } from '@/components/proposal/live';
import { proposalStatus, StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { api, errorMessage, json } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { refreshProposals, useProposals } from '@/lib/hooks';

const VIEWS = [['', 'All', 'all'], ['draft', 'Drafts', 'draft'], ['review', 'In review', 'review'], ['sent', 'Sent', 'sent'], ['won', 'Won', 'won'], ['lost', 'Lost', 'lost']] as const;
export default function Page() { return <Suspense><ProposalsPage /></Suspense>; }
function ProposalsPage() {
  const router = useRouter(), templates = useSearchParams().get('tab') === 'templates', send = useCan('send'), on = useFeature('proposals'), [busy, setBusy] = useState('');
  const create = async (body: object, key = 'new') => { setBusy(key); try { const p = await api<ProposalDetailDto>('/proposals', json(body)); void refreshProposals(); router.push(`/proposals/${p.id}`); } catch (e) { toast.error(errorMessage(e)); setBusy(''); } };
  return (
    <PageFrame title="Proposals" action={send && on && <>{!templates && <DraftWithAi />}<Button disabled={!!busy} onClick={() => void create({ template: templates })}>{busy === 'new' ? 'One moment' : templates ? 'New template' : 'New proposal'}</Button></>}>
      <Tabs label="Proposals or templates" value={templates ? 'templates' : 'all'} onChange={(k) => router.replace(k === 'templates' ? '/proposals?tab=templates' : '/proposals')} items={[{ key: 'all', label: 'Proposals' }, { key: 'templates', label: 'Templates' }] as const} />
      {templates ? <Templates busy={busy} on={on && send} create={create} /> : <List on={on && send} create={() => void create({})} />}
      {!on && <Upgrade feature="proposals" />}
    </PageFrame>
  );
}
const when = (p: ProposalDto) => (p.status === 'SENT' ? (p.viewedAt ? `Opened ${timeAgo(p.viewedAt)}` : `Sent ${p.sentAt ? timeAgo(p.sentAt) : ''}, not opened`) : p.endedAt ? `${proposalStatus(p.status).label} ${timeAgo(p.endedAt)}` : `Changed ${timeAgo(p.updatedAt)}`);
function List({ on, create }: { on: boolean; create: () => void }) {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>(''), [text, setText] = useState(''), q = useDeferredValue(text.trim()), [page, setPage] = useState(1), router = useRouter();
  const { data, error, mutate } = useProposals({ view, q, page });
  if (error && !data) return <LoadError error={error} retry={() => void mutate()} />;
  if (!data) return <Loading />;
  if (!data.counts.all && !q) return on ? <Empty title="Write your first proposal" text="Put text, pictures and prices on one page. Your client reads it, chooses options, signs and pays."><Button onClick={create}>New proposal</Button></Empty> : null;
  return <>
    <div className="flex flex-wrap items-center justify-between gap-4"><Tabs label="Status" value={view} onChange={(v) => { setView(v); setPage(1); }} items={VIEWS.map(([key, label, c]) => ({ key, label, count: data.counts[c as keyof ProposalListDto['counts']] }))} /><Input type="search" aria-label="Search proposals" placeholder="Search by title or client" value={text} onChange={(e) => { setText(e.target.value); setPage(1); }} className="max-w-xs" /></div>
    {!data.items.length ? <p className="rounded-card bg-tile p-10 text-center text-sm text-muted-foreground">Nothing here right now.</p> : <table className="w-full table-fixed border-separate border-spacing-0 text-sm"><thead><tr className={headRow}><th scope="col" className="rounded-l-xl pl-4">Proposal</th><th scope="col" className="hidden w-[22%] md:table-cell">Client</th><th scope="col" className="hidden w-36 pr-6 text-right sm:table-cell">Value</th><th scope="col" className="w-40 rounded-r-xl">Status</th></tr></thead>
      <tbody>{data.items.map((p, i) => <tr key={p.id} style={nth(i)} className={`${bodyRow} cursor-pointer`} onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) router.push(`/proposals/${p.id}`); }}><td className="pl-4 pr-3"><Link href={`/proposals/${p.id}`} className="block truncate rounded font-medium hover:underline">{p.title}</Link><span className="block truncate text-xs text-muted-foreground">{when(p)}{!p.mine && `, by ${p.owner.name}`}</span></td><td className="hidden pr-3 md:table-cell"><span className="block truncate">{p.client.name || 'No client yet'}</span><span className="block truncate text-xs text-muted-foreground">{p.client.company}</span></td><td className="hidden pr-6 text-right tabular-nums sm:table-cell">{p.value ? money(p.value, p.currency) : ''}</td><td>{p.viewingNow ? <Now /> : <StatusPill {...proposalStatus(p.status)} className="border-border bg-white" />}</td></tr>)}</tbody></table>}
    <Pager page={page} total={data.total} size={15} onPage={setPage} />
  </>;
}
function Templates({ busy, on, create }: { busy: string; on: boolean; create: (body: object, key?: string) => Promise<void> }) {
  const [page, setPage] = useState(1), [removing, setRemoving] = useState<ProposalDto | null>(null), { data, error, mutate } = useProposals({ template: 1, page, pageSize: 12 });
  if (error && !data) return <LoadError error={error} retry={() => void mutate()} />;
  if (!data) return <Loading />;
  if (!data.items.length) return on ? <Empty title="Make your first proposal template" text="Write it once, then start every new proposal from it."><Button disabled={!!busy} onClick={() => void create({ template: true })}>New template</Button></Empty> : null;
  return <><ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{data.items.map((t, i) => <li key={t.id} className="stagger animate-enter" style={nth(i)}><div className={cardClass}>
      <Link href={`/proposals/${t.id}`} className="block rounded-2xl"><CardFace status="review" label="Template" title={t.title} meta={t.mine ? `Changed ${timeAgo(t.updatedAt)}` : t.owner.name} aside={t.shared && <UsersIcon size={17} aria-label="Shared with the team" className="shrink-0" />} preview={<div className="flex min-h-44 flex-col gap-2 p-4"><PresentationIcon size={22} /><span className="line-clamp-2 text-xs font-medium">{t.title}</span>{[100, 90, 96, 60, 100, 82].map((w, n) => <span key={n} className="h-1 rounded-full bg-[#e4e4de]" style={{ width: `${w}%` }} />)}</div>} /></Link>
      {on && <div className="flex gap-2 px-2 pb-1 pt-2"><Button size="sm" className="flex-1" disabled={!!busy} aria-label={`Use ${t.title}`} onClick={() => void create({ from: t.id }, t.id)}>{busy === t.id ? 'One moment' : 'Use'}</Button><DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="outline" aria-label={`More actions for ${t.title}`}><DotsThreeIcon weight="bold" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{t.mine && <DropdownMenuItem asChild><Link href={`/proposals/${t.id}`}><PencilSimpleIcon />Edit</Link></DropdownMenuItem>}<DropdownMenuItem onSelect={() => void create({ from: t.id, template: true })}><CopyIcon />Duplicate</DropdownMenuItem>{t.mine && <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(t)}><TrashIcon />Delete</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu></div>}</div></li>)}</ul>
    <Pager page={page} total={data.total} size={12} onPage={setPage} />
    <Confirm open={!!removing} onClose={() => setRemoving(null)} title="Delete this template?" text={`“${removing?.title}” is removed. Proposals you made from it stay.`} yes="Delete template" act={async () => { await api(`/proposals/${removing!.id}`, json({}, 'DELETE')); await refreshProposals(); }} /></>;
}
