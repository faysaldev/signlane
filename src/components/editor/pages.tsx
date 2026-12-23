'use client';
import { displayedSize, type PageInfo } from '@/shared';
import { cn } from 'cn';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { type ComponentType, type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api';
import { useT } from '@/lib/lang';
import { PageLines } from './skeleton';
import type { FileState } from '@/lib/use-file';
import type { CanvasProps } from './pdf-canvas';

const loadCanvas = () => import('./pdf-canvas').then((m) => m.PdfCanvas);
type Report = (key: string, el: HTMLElement | null) => void;
/** An empty place for a page. It says when it is near the screen, so a 500 page file stays fast. */
function Slot({ id, root, report, className, style }: { id: string; root: RefObject<HTMLElement | null>; report: Report; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = ref.current!, o = new IntersectionObserver((all) => { const e = all.at(-1); report(id, e?.isIntersecting ? el : null); }, { root: root.current, rootMargin: '120% 0px' }); o.observe(el); return () => { o.disconnect(); report(id, null); }; }, [id, root, report]);
  return <div ref={ref} className={className} style={style} />;
}

/** The pages take their real size at once, before the file arrives, so everything around them works from the start. */
export function PagesView({ file, pages, zoom, overlay, onPage, scroller, rail = true, text = !overlay, onPdf }: { file: FileState; pages: PageInfo[]; zoom: number; overlay?: (page: number, size: { width: number; height: number }) => ReactNode; onPage: (n: number) => void; scroller: RefObject<HTMLDivElement | null>; rail?: boolean; /** Selectable text, also read by screen readers. */ text?: boolean; onPdf?: (pdf: PDFDocumentProxy) => void }) {
  const t = useT(), [avail, setAvail] = useState(0), [ready, setReady] = useState<string>(), [broken, setBroken] = useState<string>();
  const [current, setCurrent] = useState(1), [slots, setSlots] = useState<Record<string, HTMLElement>>({});
  const railRef = useRef<HTMLDivElement>(null);
  const [Canvas, setCanvas] = useState<ComponentType<CanvasProps>>(), [lost, setLost] = useState(false), [round, setRound] = useState(0);
  useEffect(() => { let on = true; loadCanvas().then((c) => on && setCanvas(() => c), () => on && setLost(true)); return () => { on = false; }; }, [round]);
  const report = useCallback<Report>((key, el) => setSlots((all) => { if ((all[key] ?? null) === el) return all; const { [key]: _old, ...rest } = all; return el ? { ...rest, [key]: el } : rest; }), []);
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
  const { url } = file, loaded = !!url && ready === url, problem = file.error ? t(errorMessage(file.error)) : lost || (url && broken === url) ? t('This PDF could not be shown. Reload the page to try again.') : null, percent = file.progress === null || file.progress >= 1 ? null : Math.round(file.progress * 100);
  return (
    <div className="relative flex min-h-0 min-w-0 flex-1">
      {rail && pages.length > 1 && (
        <div ref={railRef} className="hidden w-32 shrink-0 space-y-3 overflow-y-auto border-r p-4 xl:block" aria-label={t('Page thumbnails')} role="navigation">
          {sizes.map((s, i) => (
            <button key={i} data-thumb={i + 1} aria-label={t('Go to page {page}', { page: i + 1 })} aria-current={current === i + 1 ? 'page' : undefined} onClick={() => goToPage(scroller, i + 1)} className="block w-full text-center text-xs text-muted-foreground">
              <Slot id={`rail:${i + 1}`} root={railRef} report={report} className={cn('pointer-events-none mx-auto mb-1 overflow-hidden rounded-md border paper bg-white', current === i + 1 && 'ring-2 ring-ring')} style={{ width: 92, height: (92 * s.height) / s.width }} />{i + 1}
            </button>
          ))}
        </div>
      )}
      <div ref={scroller} onScroll={onScroll} data-scroller tabIndex={0} role="group" aria-label={t('Documents')} aria-busy={!loaded && !problem} className="outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50 relative min-w-0 flex-1 overflow-auto bg-segment">
        <div className="mx-auto flex w-max min-w-full flex-col items-center gap-5 p-4 pb-40">
          {scale > 0 && sizes.map((s, i) => (
            <div key={i} data-page={i + 1} className="relative paper bg-white shadow-soft" style={{ width: s.width * scale, height: s.height * scale, containerType: 'size' }}>
              {!loaded && !problem && i < 3 && <PageLines />}
              <Slot id={`page:${i + 1}`} root={scroller} report={report} className="absolute inset-0 overflow-hidden" />
              {overlay?.(i + 1, s)}
            </div>
          ))}
        </div>
      </div>
      {problem ? <div role="alert" className="absolute left-1/2 top-6 z-30 flex w-max max-w-[90%] -translate-x-1/2 flex-col items-center gap-3 rounded-2xl border bg-raised p-5 text-center text-sm shadow-lift"><p>{problem}</p><Button size="sm" onClick={() => { setBroken(undefined); if (lost) { setLost(false); setRound((n) => n + 1); } if (!url || broken === url) file.retry(); }}>{t('Try again')}</Button></div>
        : !loaded && <p role="status" className="pointer-events-none absolute left-1/2 top-6 z-30 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-full border bg-raised px-4 py-2 text-sm shadow-soft">{t('Loading the document')}<span aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-segment"><span className={cn('block h-full origin-left rounded-full bg-primary transition-transform duration-300 ease-enter', percent === null && 'animate-pulse')} style={{ transform: `scaleX(${percent === null ? 1 : Math.max(0.05, percent / 100)})` }} /></span></p>}
      {url && Canvas && <Canvas key={url} url={url} slots={slots} text={text} links={!overlay} width={(where, n) => { const s = sizes[n - 1]; return !s ? 0 : where === 'rail' ? 92 : s.width * scale; }} onReady={(pdf) => { setReady(url); onPdf?.(pdf); }} onBroken={() => setBroken(url)} />}
    </div>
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
