'use client';
import { useEffect, useState } from 'react';
import { Document, Page } from 'react-pdf';
import { fileBlobUrl } from '@/lib/api';
import { pdfOptions } from './pdf';
/** First page of a document, for dashboard cards. */
export default function PdfThumb({ id, kind, width }: { id: string; kind: 'original' | 'final'; width: number }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => { let on = true; fileBlobUrl(id, kind).then((u) => on && setUrl(u), () => {}); return () => { on = false; }; }, [id, kind]);
  const blank = <div className="h-44" />;
  if (!url) return blank;
  return <Document file={url} options={pdfOptions} loading={blank} error={blank}><Page pageNumber={1} width={width} renderTextLayer={false} renderAnnotationLayer={false} loading={blank} error={blank} className="animate-enter" /></Document>;
}
