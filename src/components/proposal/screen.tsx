'use client';
import type { ProposalDetailDto } from '@/shared';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import useSWR from 'swr';
import { useCan } from '@/components/app/parts';
import { Folder } from '@/components/art/folder';
import { Button } from '@/components/ui/button';
import { api, ApiError, errorMessage } from '@/lib/api';
const wait = () => <div className="h-full animate-pulse bg-tile" aria-label="Loading" />;
const ProposalEditor = dynamic(() => import('./editor').then((m) => m.ProposalEditor), { ssr: false, loading: wait });
const ProposalTrack = dynamic(() => import('./track').then((m) => m.ProposalTrack), { ssr: false, loading: wait });

export function ProposalScreen({ id }: { id: string }) {
  // Drafts are never fetched again while someone writes. Sent proposals refresh by themselves.
  const [visit] = useState(() => crypto.randomUUID()), comments = useSearchParams().get('comments') === '1', send = useCan('send');
  const edits = (p?: ProposalDetailDto) => !!p && p.mine && send && (p.status === 'DRAFT' || p.status === 'TEMPLATE');
  const { data: p, error, mutate } = useSWR([id, visit, 'proposal'], ([x]) => api<ProposalDetailDto>(`/proposals/${x}`), { revalidateOnFocus: false, revalidateOnReconnect: false, refreshInterval: (x) => (x && !edits(x) ? 5000 : 0) });
  const onChange = useCallback((x: ProposalDetailDto) => { void mutate(x, { revalidate: false }); }, [mutate]);
  if (error && !p) return <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center"><Folder tone="blue" /><h1 className="text-2xl">{error instanceof ApiError && error.status === 404 ? 'We could not find this proposal' : errorMessage(error)}</h1><Button asChild><Link href="/proposals">Back to proposals</Link></Button></div>;
  if (!p) return wait();
  return edits(p) ? <ProposalEditor key={p.id} start={p} comments={comments} onChange={onChange} /> : <ProposalTrack p={p} comments={comments} onChange={onChange} />;
}
