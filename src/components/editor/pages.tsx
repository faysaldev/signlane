'use client';
import { displayedSize, type PageInfo } from '@/shared';
import { cn } from 'cn';
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { Document, Page } from 'react-pdf';
import { useT } from '@/lib/lang';
import { pdfOptions } from './pdf';

/** Renders children only near the screen, so a 500 page file stays fast. */
function Near({ children, root, className, style, ...rest }: { children: ReactNode; root: RefObject<HTMLElement | null>; className?: string; style?: React.CSSProperties } & Record<`data-${string}`, unknown>) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => { const o = new IntersectionObserver(([e]) => setNear(!!e?.isIntersecting), { root: root.current, rootMargin: '120% 0px' }); o.observe(ref.current!); return () => o.disconnect(); }, [root]);
  return <div ref={ref} className={className} style={style} {...rest}>{near && children}</div>;
}

export function PagesView({ url, pages, zoom, overlay, onPage, scroller, rail = true, text = !overlay }: { url: string; pages: PageInfo[]; zoom: number; overlay?: (page: number, size: { width: number; height: number }) => ReactNode; onPage: (n: number) => void; scroller: RefObject<HTMLDivElement | null>; rail?: boolean; /** Selectable text, also read by screen readers. */ text?: boolean }) {
  const t = useT(), [avail, setAvail] = useState(0);
  const [current, setCurrent] = useState(1);
  const railRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = scroller.current!; const o = new ResizeObserver(() => setAvail(el.clientWidth)); o.observe(el); return () => o.disconnect(); }, [scroller]);
  const sizes = pages.map(displayedSize);
  const widest = Math.max(...sizes.map((s) => s.width));
  // At 100% the widest page fits the space, up to a comfortable reading width.
  const scale = avail ? (Math.min(avail - 32, 820) / widest) * zoom : 0;
  function onScroll() {
    const el = scroller.current;
    if (!el) return; // a last scroll event can arrive while the page is closing
    const mid = el.getBoundingClientRect().top + el.clientHeight * 0.4;
    let n = 1;
    for (const p of el.querySelectorAll<HTMLElement>('[data-page]')) { if (p.getBoundingClientRect().top <= mid) n = Number(p.dataset.page); else break; }
    if (n !== current) { setCurrent(n); onPage(n); railRef.current?.querySelector(`[data-thumb="${n}"]`)?.scrollIntoView({ block: 'nearest' }); }
  }
  const failed = <p className="p-10 text-center">{t('This PDF could not be shown. Reload the page to try again.')}</p>;
  return (
    <Document file={url} options={pdfOptions} className="flex min-h-0 min-w-0 flex-1" loading={<div className="flex-1 animate-pulse bg-segment" />} error={failed} externalLinkTarget="_blank" externalLinkRel="noopener noreferrer">
      {rail && pages.length > 1 && (
        <div ref={railRef} className="hidden w-32 shrink-0 space-y-3 overflow-y-auto border-r p-4 xl:block" aria-label={t('Page thumbnails')} role="navigation">
          {sizes.map((s, i) => (
            <button key={i} data-thumb={i + 1} aria-label={t('Go to page {page}', { page: i + 1 })} aria-current={current === i + 1 ? 'page' : undefined} onClick={() => goToPage(scroller, i + 1)} className="block w-full text-center text-xs text-muted-foreground">
              <Near root={railRef} className={cn('mx-auto mb-1 overflow-hidden rounded-md border paper bg-white', current === i + 1 && 'ring-2 ring-ring')} style={{ width: 92, height: (92 * s.height) / s.width }}><Page pageNumber={i + 1} width={92} renderTextLayer={false} renderAnnotationLayer={false} loading="" /></Near>{i + 1}
            </button>
          ))}
        </div>
      )}
      <div ref={scroller} onScroll={onScroll} data-scroller tabIndex={0} role="group" aria-label={t('Documents')} className="outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50 relative min-w-0 flex-1 overflow-auto bg-segment">
        <div className="mx-auto flex w-max min-w-full flex-col items-center gap-5 p-4 pb-40">
          {scale > 0 && sizes.map((s, i) => (
            <div key={i} data-page={i + 1} className="relative paper bg-white shadow-soft" style={{ width: s.width * scale, height: s.height * scale, containerType: 'size' }}>
              <Near root={scroller} className="absolute inset-0 overflow-hidden"><Page pageNumber={i + 1} width={s.width * scale} renderTextLayer={text} renderAnnotationLayer={!overlay} loading="" /></Near>
              {overlay?.(i + 1, s)}
            </div>
          ))}
        </div>
      </div>
    </Document>
  );
}
export function goToPage(scroller: RefObject<HTMLElement | null>, n: number) {
  const el = scroller.current, p = el?.querySelector<HTMLElement>(`[data-page="${n}"]`);
  if (el && p) el.scrollTo({ top: p.offsetTop - 16, behavior: 'smooth' });
}
export function ZoomBar({ zoom, setZoom, page, count, go }: { zoom: number; setZoom: (z: number) => void; page: number; count: number; go: (n: number) => void }) {
  const b = 'size-9 rounded-lg hover:bg-segment disabled:opacity-40';
  const t = useT(), step = (d: number) => setZoom(Math.min(3, Math.max(0.5, Math.round((zoom + d) * 4) / 4)));
  return (
    <div className="flex items-center rounded-xl border bg-raised p-1 text-sm shadow-soft">
      <button className={b} aria-label={t('Previous page')} disabled={page <= 1} onClick={() => go(page - 1)}>↑</button><span className="whitespace-nowrap px-1 tabular-nums" aria-live="polite">{page} / {count}</span><button className={b} aria-label={t('Next page')} disabled={page >= count} onClick={() => go(page + 1)}>↓</button>
      <span className="mx-1 h-5 border-l" />
      <button className={b} aria-label={t('Zoom out')} disabled={zoom <= 0.5} onClick={() => step(-0.25)}>−</button><button className="rounded px-1 tabular-nums" onClick={() => setZoom(1)}><span className="sr-only">{t('Reset zoom')}, </span>{Math.round(zoom * 100)}%</button><button className={b} aria-label={t('Zoom in')} disabled={zoom >= 3} onClick={() => step(0.25)}>+</button>
    </div>
  );
}
