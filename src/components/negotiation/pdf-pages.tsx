'use client';
import type { PageInfo } from '@/shared';
import { ChatCircleIcon } from '@phosphor-icons/react';
import { useRef, useState } from 'react';
import useSWR from 'swr';
import { goToPage, PagesView, ZoomBar } from '@/components/editor/pages';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

/** A PDF stays as it is. Both sides can only talk about its pages. */
export default function PdfPages({ base, pages, count, talk }: { base: string; pages: PageInfo[]; count: (page: number) => number; talk?: (page: number) => void }) {
  const { data } = useSWR<{ url: string }>(`${base}/view`, api, { revalidateOnFocus: false, revalidateOnReconnect: false, revalidateIfStale: false }), scroller = useRef<HTMLDivElement>(null), [page, setPage] = useState(1), [zoom, setZoom] = useState(1), n = count(page);
  return <div className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><ZoomBar zoom={zoom} setZoom={setZoom} page={page} count={pages.length} go={(p) => goToPage(scroller, p)} />{talk && <Button variant="outline" onClick={() => talk(page)}><ChatCircleIcon />Comment on page {page}{n > 0 && ` (${n})`}</Button>}</div>
    <div className="flex h-[70dvh] overflow-hidden rounded-card border">{data ? <PagesView url={data.url} pages={pages} zoom={zoom} onPage={setPage} scroller={scroller} rail={false} /> : <div className="flex-1 animate-pulse bg-segment" />}</div></div>;
}
