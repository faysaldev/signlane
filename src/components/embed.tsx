'use client';
import type { EnvelopeDetailDto } from '@/shared';
import { useCallback, useEffect, useState } from 'react';
import useSWR from 'swr';
import { UploadProvider } from '@/components/app/upload';
import { Folder } from '@/components/art/folder';
import { Card } from '@/components/sign/sign-screen';
import { Button } from '@/components/ui/button';
import { api, ApiError, errorMessage, setEmbedSession } from '@/lib/api';
import { keepSession, keptSession, tell } from '@/lib/embed';
import { EmbedProvider } from '@/lib/embed-context';
import { Builder } from './envelope/builder';

export const NotAllowed = () => <Card art={<Folder tone="blue" />} title="This page cannot be shown here"><p>The site around it is not on the list of allowed sites.</p></Card>;
/** Preparing one envelope or template inside another site. */
export function EmbedEditor({ id, origin }: { id: string; origin: string }) {
  const [visit] = useState(() => crypto.randomUUID());
  const { data: env, error, mutate } = useSWR([id, visit, 'embed'], () => {
    const token = /#token=([\w-]+)/.exec(window.location.hash)?.[1] ?? keptSession(id);
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    if (token) keepSession(id, token);
    setEmbedSession(token);
    return api<EnvelopeDetailDto>(`/envelopes/${id}`);
  }, { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false });
  const onChange = useCallback((e: EnvelopeDetailDto) => { void mutate(e, { revalidate: false }); }, [mutate]);
  const status = env?.status, sent = status === 'SENT' || status === 'SCHEDULED', failed = !!error && !env;
  useEffect(() => { if (failed) tell(origin, 'expired', id); if (status) tell(origin, sent ? 'sent' : 'ready', id); }, [status, sent, failed, origin, id]);
  if (failed) { const gone = error instanceof ApiError && [401, 403, 404].includes(error.status); return <Card art={<Folder tone="blue" />} title={gone ? 'This link no longer works' : 'We could not open this'}><p>{gone ? 'Go back and open it again.' : errorMessage(error)}</p>{!gone && <Button onClick={() => void mutate()}>Try again</Button>}</Card>; }
  if (!env) return <main id="main" className="h-dvh animate-pulse bg-tile" aria-label="Loading" />;
  if (status !== 'DRAFT' && status !== 'TEMPLATE') return <Card art={<Folder tone="teal" />} title={status === 'SCHEDULED' ? 'Scheduled' : sent ? 'Sent' : 'This can no longer be changed'}><p>{sent ? `${env.title} is on its way.` : env.title}</p></Card>;
  return <EmbedProvider value={origin}><UploadProvider><main id="main" className="h-dvh bg-white"><Builder env={env} onChange={onChange} /></main></UploadProvider></EmbedProvider>;
}
