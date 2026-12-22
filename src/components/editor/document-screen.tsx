'use client';
import type { DocumentDetailDto } from '@/shared';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { Folder } from '@/components/art/folder';
import { Button } from '@/components/ui/button';
import { api, ApiError, errorMessage } from '@/lib/api';
import { Editor } from './editor';
import { Signed } from './signed';
import { pendingSaves } from './use-fields';

export default function DocumentScreen({ id }: { id: string }) {
  // Data is not refetched while editing, so a background refresh can never replace unsaved work.
  // The key is new on every visit, because a cached copy could be older than the last autosave.
  const [visit] = useState(() => crypto.randomUUID());
  const { data: doc, error, mutate } = useSWR([id, visit], async ([docId]): Promise<DocumentDetailDto> => { await pendingSaves.get(docId); return api(`/documents/${docId}`); }, { revalidateOnFocus: false, revalidateOnReconnect: false, refreshInterval: (d) => (d?.status === 'PROCESSING' ? 700 : 0) });
  const router = useRouter(), envelope = doc?.status !== 'COMPLETED' ? doc?.envelope?.id : undefined;
  useEffect(() => { if (envelope) router.replace(`/envelopes/${envelope}`); }, [envelope, router]);
  const wasProcessing = useRef(false);
  if (doc?.status === 'PROCESSING') wasProcessing.current = true;
  if (error && !doc) return <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center"><Folder tone="blue" /><h1 className="text-2xl">{error instanceof ApiError && error.status === 404 ? 'We could not find this document' : errorMessage(error)}</h1><Button asChild><Link href="/dashboard">Back to overview</Link></Button></div>;
  if (!doc || envelope) return <div className="h-full animate-pulse bg-tile" aria-label="Loading" />;
  if (doc.status === 'PROCESSING') return <div role="status" className="group flex h-full flex-col items-center justify-center gap-5 p-6 text-center"><Folder tone="teal" className="animate-pulse" /><h1 className="text-2xl">Making your signed PDF</h1><p className="text-muted-foreground">This usually takes a few seconds.</p></div>;
  if (doc.status === 'COMPLETED') return <Signed doc={doc} fresh={wasProcessing.current} />;
  return <Editor key={`${doc.status}-${doc.revision}`} doc={doc} reload={() => mutate()} />;
}
