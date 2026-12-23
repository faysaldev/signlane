'use client';
import type { EnvelopeDetailDto } from '@/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import useSWR from 'swr';
import { Folder } from '@/components/art/folder';
import { Button } from '@/components/ui/button';
import { api, ApiError, errorMessage } from '@/lib/api';
import { refreshEnvelopes } from '@/lib/hooks';
import { Builder } from './builder';
import { TemplateView } from './template';
import { Track } from './track';

const LIVE = ['SCHEDULED', 'SENT', 'FINISHING'];
export function EnvelopeScreen({ id }: { id: string }) {
  // Drafts are never refetched while editing. Sent envelopes refresh by themselves.
  const [visit] = useState(() => crypto.randomUUID());
  const { data: env, error, mutate } = useSWR([id, visit, 'envelope'], ([x]) => api<EnvelopeDetailDto>(`/envelopes/${x}`), { revalidateOnFocus: false, revalidateOnReconnect: false, refreshInterval: (e) => (e && LIVE.includes(e.status) ? (e.undo ? 1000 : 3000) : 0) });
  const onChange = useCallback((e: EnvelopeDetailDto) => { void mutate(e, { revalidate: false }); }, [mutate]);
  const status = env?.status;
  useEffect(() => { if (status) void refreshEnvelopes(); }, [status]);
  if (error && !env) return <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center"><Folder tone="blue" /><h1 className="text-2xl">{error instanceof ApiError && error.status === 404 ? 'We could not find this envelope' : errorMessage(error)}</h1><Button asChild><Link href="/envelopes">Back to agreements</Link></Button></div>;
  if (!env) return <div className="h-full animate-pulse bg-tile" aria-label="Loading" />;
  if (env.status === 'TEMPLATE' && !env.mine) return <TemplateView env={env} />;
  return (env.status === 'DRAFT' && env.mine) || env.status === 'TEMPLATE' ? <Builder env={env} onChange={onChange} /> : <Track env={env} onChange={onChange} />;
}
