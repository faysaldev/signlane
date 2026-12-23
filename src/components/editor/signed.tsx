'use client';
import type { DocumentDetailDto } from '@/shared';
import { HelpButton } from '@/components/app/help';
import { ArrowLeftIcon, CheckCircleIcon, DownloadSimpleIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AiButton } from '@/components/app/ai';
import { Button } from '@/components/ui/button';
import { downloadFile, errorMessage, fileBlobUrl } from '@/lib/api';
import { shortDate } from '@/lib/format';
import { refreshDocuments } from '@/lib/hooks';
import { goToPage, PagesView, ZoomBar } from './pages';

export function Signed({ doc, fresh }: { doc: DocumentDetailDto; fresh: boolean }) {
  const [url, setUrl] = useState<string>();
  const [page, setPage] = useState(1), [zoom, setZoom] = useState(1);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { let on = true; fileBlobUrl(doc.id, 'final').then((u) => on && setUrl(u), (e) => toast.error(errorMessage(e))); if (fresh) void refreshDocuments(); return () => { on = false; }; }, [doc.id, fresh]);
  const get = (kind: 'original' | 'final') => downloadFile(doc.id, kind).catch((e) => toast.error(errorMessage(e)));
  return (
    <div className="flex h-full flex-col">
      <title>{doc.name}</title>
      <div className="relative flex flex-wrap items-center gap-3 overflow-hidden border-b bg-linear-to-r from-good-soft to-panel px-4 py-3 sm:px-6">
        {fresh && <span aria-hidden className="absolute inset-y-0 left-0 w-1/3 animate-sweep bg-primary/50 blur-md" />}
        <Link href="/dashboard" aria-label="Back to overview" className="relative rounded-lg p-2 hover:bg-raised"><ArrowLeftIcon size={18} /></Link>
        <CheckCircleIcon size={26} weight="fill" className="relative text-good" />
        <div className="relative min-w-0 flex-1"><h1 className="truncate text-lg">{doc.name}</h1><p className="text-sm text-muted-foreground">Signed {shortDate(doc.completedAt!)}</p></div>
        <div className="relative flex flex-wrap items-center gap-2"><HelpButton className="shrink-0 rounded-lg p-2 hover:bg-segment" /><AiButton documentId={doc.id} name={doc.name} kinds={['summary', 'ask', 'contract', 'risks', 'review']} envelopeId={doc.envelope?.id} /><Button variant="outline" onClick={() => get('original')}>Original</Button><Button onClick={() => get('final')}><DownloadSimpleIcon />Download signed PDF</Button></div>
      </div>
      <div className="relative flex min-h-0 flex-1">
        {url ? <PagesView url={url} pages={doc.pages} zoom={zoom} onPage={setPage} scroller={scroller} /> : <div className="flex-1 animate-pulse bg-segment" />}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2"><ZoomBar zoom={zoom} setZoom={setZoom} page={page} count={doc.pageCount} go={(n) => goToPage(scroller, n)} /></div>
      </div>
      <details className="border-t px-6 py-3 text-xs text-muted-foreground"><summary className="cursor-pointer rounded">File fingerprints (SHA-256)</summary><dl className="mt-2 grid gap-1 break-all font-mono sm:grid-cols-[6rem_1fr]"><dt>Original</dt><dd>{doc.originalSha256}</dd><dt>Signed</dt><dd>{doc.finalSha256}</dd></dl></details>
    </div>
  );
}
