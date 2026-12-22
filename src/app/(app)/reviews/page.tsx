'use client';
import { money } from '@/shared';
import { SealCheckIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { Empty, LoadError, Loading, nth, Upgrade, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { Folder } from '@/components/art/folder';
import { cardGradient, StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { timeAgo } from '@/lib/format';
import { useReviews } from '@/lib/hooks';

export default function ReviewsPage() {
  const on = useFeature('proposals'), { data, error, mutate } = useReviews(on);
  return <PageFrame title="Reviews">{!on ? <Upgrade feature="proposals" /> : error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading /> : !data.items.length ? <Empty art={<Folder tone="teal"><SealCheckIcon size={30} className="text-white" /></Folder>} title="Nothing waits for you" text="Proposals over your team’s limits show up here before they go to a client." />
    : <ul className="grid gap-4 md:grid-cols-2">{data.items.map((r, i) => <li key={r.id} style={{ ...nth(i), background: cardGradient('review') }} className="stagger flex animate-enter flex-col gap-4 rounded-card border p-6"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate text-lg">{r.proposal.title}</h2><p className="truncate text-sm text-[#50504b]">{[r.proposal.client.name, r.proposal.client.company].filter(Boolean).join(', ') || 'No client yet'}</p></div><StatusPill status="review" className="shrink-0" /></div><p className="text-2xl font-medium tabular-nums">{money(r.proposal.value, r.proposal.currency)}<span className="block text-xs font-normal text-[#50504b]">Monthly and yearly prices count for one year</span></p><p className="text-sm text-[#50504b]">{r.rule}. {r.askedBy} asked {timeAgo(r.since)}.</p><Button asChild className="mt-auto self-start"><Link href={`/proposals/${r.proposal.id}`} aria-label={`Review ${r.proposal.title}`}>Review</Link></Button></li>)}</ul>}</PageFrame>;
}
