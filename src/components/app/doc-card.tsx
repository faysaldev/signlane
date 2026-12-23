'use client';
import type { DocumentDto } from '@/shared';
import { cn } from 'cn';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cardGradient, documentHref, documentStatus, StatusPill, type VisualStatus } from '@/components/status';
import { pages, timeAgo } from '@/lib/format';
const PdfThumb = dynamic(() => import('@/components/editor/pdf-thumb'), { ssr: false });

/** Shared by the dashboard and the landing page demo. */
export function CardFace({ status, title, meta, preview, aside, label }: { status: VisualStatus; title: string; meta: string; preview: ReactNode; aside?: ReactNode; label?: string }) {
  return (
    <>
      <div className="relative h-32 overflow-hidden rounded-2xl" style={{ background: cardGradient(status) }}>
        <StatusPill key={status} status={status} label={label} className="absolute left-2.5 top-2.5 z-10" />
        <div className="absolute left-1/2 top-7 w-36 -translate-x-1/2 -rotate-3 overflow-hidden rounded-lg paper bg-white shadow-soft transition-transform duration-500 ease-enter group-hover:-translate-y-1.5 motion-reduce:transform-none">{preview}</div>
      </div>
      <div className="flex items-center justify-between gap-2 px-2 pb-1 pt-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{title}</p><p className="truncate text-xs text-muted-foreground">{meta}</p></div>{aside}</div>
    </>
  );
}
/** What people call it: the subject of the request it was sent with, or else its own name. */
export const titleOf = (d: DocumentDto) => d.envelope?.title || d.name;
export const cardClass = 'group block rounded-card border border-transparent bg-card-soft p-2 transition-[transform,box-shadow,border-color] duration-200 ease-enter hover:-translate-y-1 hover:border-panel hover:shadow-lift focus-visible:shadow-lift';
export function DocCard({ doc, index }: { doc: DocumentDto; index: number }) {
  return (
    <div className="stagger animate-enter" style={{ '--i': index } as React.CSSProperties}>
      <Link href={documentHref(doc)} className={cn(cardClass)}>
        <CardFace {...documentStatus(doc)} title={titleOf(doc)} meta={`${titleOf(doc) !== doc.name ? `${doc.name} · ` : ''}Edited ${timeAgo(doc.updatedAt)} · ${pages(doc.pageCount)}`} preview={<PdfThumb id={doc.id} kind={doc.status === 'COMPLETED' ? 'final' : 'original'} width={144} />} />
      </Link>
    </div>
  );
}
