'use client';
import { arrangeBody, displayedSize, type DocumentDetailDto, type PageInfo } from '@/shared';
import { ArrowClockwiseIcon, ArrowLeftIcon, ArrowRightIcon, FilePlusIcon, FolderOpenIcon, TrashIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Document, Page } from 'react-pdf';
import { toast } from 'sonner';
import { pdfOptions } from '@/components/editor/pdf';
import { FormField, FormProblem } from '@/components/form';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, errorMessage, fileBlobUrl, json } from '@/lib/api';
import { plural } from '@/lib/format';
import { refreshDocuments, useDocuments } from '@/lib/hooks';
import { Loading } from './parts';
import { PageFrame } from './shell';
import { useUpload, useUploadTarget } from './upload';

type Turn = 0 | 90 | 180 | 270;
interface Sheet { key: string; documentId: string; page: number; rotate: Turn }
interface Source { doc: DocumentDetailDto; url: string }
export default function Arrange() {
  const router = useRouter(), { pick } = useUpload(), files = useDocuments({ pageSize: 50 }).data?.items.filter((d) => d.status === 'DRAFT' || d.status === 'COMPLETED') ?? [];
  const [sources, setSources] = useState<Record<string, Source>>({}), [sheets, setSheets] = useState<Sheet[]>([]), [name, setName] = useState(''), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false), [ready, setReady] = useState(false), [drag, setDrag] = useState<string | null>(null), [said, setSaid] = useState('');
  const add = useCallback(async (id: string) => {
    try {
      const [doc, url] = await Promise.all([api<DocumentDetailDto>(`/documents/${id}`), fileBlobUrl(id, 'original')]);
      setSources((s) => ({ ...s, [id]: { doc, url } })); setName((n) => n || doc.name);
      setSheets((s) => [...s, ...doc.pages.map((_, i): Sheet => ({ key: crypto.randomUUID(), documentId: id, page: i + 1, rotate: 0 }))]);
    } catch (e) { toast.error(errorMessage(e)); }
  }, []);
  const started = useRef(false);
  useEffect(() => { if (started.current) return; started.current = true; const from = new URLSearchParams(location.search).get('from'); void (from ? add(from) : Promise.resolve()).then(() => setReady(true)); }, [add]);
  useUploadTarget(useCallback(async (d: DocumentDetailDto) => { void refreshDocuments(); await add(d.id); }, [add]));
  const move = (key: string, to: number) => setSheets((s) => { const from = s.findIndex((x) => x.key === key), next = [...s]; if (from < 0 || to < 0 || to >= s.length) return s; const [x] = next.splice(from, 1); next.splice(to, 0, x!); return next; });
  const step = (x: Sheet, i: number, d: number) => { move(x.key, i + d); setSaid(`Page moved to position ${i + d + 1} of ${sheets.length}`); };
  async function save() {
    const body = arrangeBody.safeParse({ name, pages: sheets.map(({ documentId, page, rotate }) => ({ documentId, page, rotate })) });
    if (!body.success) return setProblem(body.error.issues[0]!.message);
    setBusy(true); setProblem('');
    try { const d = await api<DocumentDetailDto>('/documents/arrange', json(body.data)); void refreshDocuments(); toast('New document saved. The originals are unchanged.'); router.push(`/documents/${d.id}`); } catch (e) { setProblem(errorMessage(e)); setBusy(false); }
  }
  const b = 'rounded-lg p-2 text-menu hover:bg-well disabled:opacity-30';
  return (
    <PageFrame title="Arrange pages" action={<Button disabled={busy || !sheets.length} onClick={() => void save()}>{busy ? 'Saving' : 'Save as new document'}</Button>}>
      <div className="flex flex-wrap items-end gap-3"><div className="w-full sm:w-80"><FormField label="Name of the new document" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <Button variant="outline" className="h-11" onClick={() => pick()}><FilePlusIcon />Add a file</Button>
        {files.length > 0 && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" className="h-11"><FolderOpenIcon />Add from My files</Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="max-h-72 w-64">{files.map((f) => <DropdownMenuItem key={f.id} onSelect={() => void add(f.id)}><span className="truncate">{f.name}</span></DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>}</div>
      <FormProblem>{problem}</FormProblem>
      <p className="text-sm text-muted-foreground">{sheets.length ? `${plural(sheets.length, 'page')}. Drag a page, or use the arrows under it.` : ready && 'Add a file to start. Your original files stay as they are, and fields you placed are not copied.'}</p>
      <p aria-live="polite" className="sr-only">{said}</p>
      {!ready && <Loading />}
      <ol className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">{sheets.map((x, i) => { const src = sources[x.documentId]!; return (
        <li key={x.key} draggable onDragStart={(e) => { setDrag(x.key); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', x.key); }} onDragEnd={() => setDrag(null)} onDragOver={(e) => { if (!drag) return; e.preventDefault(); if (drag !== x.key) move(drag, i); }} onDrop={(e) => e.preventDefault()} className={cn('cursor-grab rounded-card border bg-tile p-2 transition-[opacity,box-shadow] duration-200 hover:border-panel hover:shadow-lift', drag === x.key && 'opacity-40')}>
          <Thumb url={src.url} page={x.page} info={src.doc.pages[x.page - 1]!} rotate={x.rotate} />
          <p className="truncate px-1 pt-2 text-xs text-muted-foreground"><span className="font-medium text-foreground">{i + 1}</span> · {src.doc.name}, page {x.page}</p>
          <div className="flex justify-between"><button className={b} disabled={!i} aria-label={`Move page ${i + 1} earlier`} onClick={() => step(x, i, -1)}><ArrowLeftIcon size={17} /></button><button className={b} aria-label={`Turn page ${i + 1}`} onClick={() => setSheets(sheets.map((s) => (s === x ? { ...s, rotate: ((s.rotate + 90) % 360) as Turn } : s)))}><ArrowClockwiseIcon size={17} /></button><button className={b} aria-label={`Remove page ${i + 1}`} onClick={() => { setSheets(sheets.filter((s) => s !== x)); setSaid('Page removed'); }}><TrashIcon size={17} /></button><button className={b} disabled={i === sheets.length - 1} aria-label={`Move page ${i + 1} later`} onClick={() => step(x, i, 1)}><ArrowRightIcon size={17} /></button></div>
        </li>); })}</ol>
    </PageFrame>
  );
}
/** Draws a page only near the screen, turned the way it will be saved. */
function Thumb({ url, page, info, rotate }: { url: string; page: number; info: PageInfo; rotate: Turn }) {
  const ref = useRef<HTMLDivElement>(null), [near, setNear] = useState(false), s = displayedSize(info), turned = rotate % 180 !== 0, w = turned ? s.height : s.width, h = turned ? s.width : s.height, width = Math.min(150, (150 * w) / h) * (turned ? h / w : 1);
  useEffect(() => { const o = new IntersectionObserver((all) => { const e = all.at(-1); setNear(!!e?.isIntersecting); }, { rootMargin: '400px' }); o.observe(ref.current!); return () => o.disconnect(); }, []);
  return <div ref={ref} className="flex h-44 items-center justify-center overflow-hidden rounded-2xl bg-segment">{near && <Document file={url} options={pdfOptions} loading="" error=""><div className="shadow-soft transition-transform duration-300 ease-enter" style={{ transform: `rotate(${rotate}deg)` }}><Page pageNumber={page} width={width} renderTextLayer={false} renderAnnotationLayer={false} loading="" /></div></Document>}</div>;
}
