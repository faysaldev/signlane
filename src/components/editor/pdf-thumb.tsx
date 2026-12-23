'use client';
import { FileTextIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { Document, Page } from 'react-pdf';
import { fileBlobUrl } from '@/lib/api';
import { PageLines } from './skeleton';
import { pdfOptions } from './pdf';
/** First page of a document, for dashboard cards. */
export default function PdfThumb({ id, kind, width }: { id: string; kind: 'original' | 'final'; width: number }) {
  const [url, setUrl] = useState<string>(), [state, setState] = useState<'loading' | 'shown' | 'failed'>('loading');
  useEffect(() => { let on = true; setState('loading'); fileBlobUrl(id, kind).then((u) => on && setUrl(u), () => on && setState('failed')); return () => { on = false; }; }, [id, kind]);
  const failed = () => setState('failed');
  return (
    <div className="relative min-h-44">
      {state === 'loading' && <PageLines />}
      {state === 'failed' && <div className="flex h-24 items-end justify-center text-[#85857d]"><FileTextIcon size={36} aria-hidden /></div>}
      {url && state !== 'failed' && <Document file={url} options={pdfOptions} suspense={false} loading="" error="" onLoadError={failed}><Page pageNumber={1} width={width} renderTextLayer={false} renderAnnotationLayer={false} suspense={false} loading="" error="" onRenderSuccess={() => setState('shown')} onLoadError={failed} onRenderError={failed} className={state === 'shown' ? 'animate-enter' : 'opacity-0'} /></Document>}
    </div>
  );
}
