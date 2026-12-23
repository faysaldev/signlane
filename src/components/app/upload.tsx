'use client';
import { type DocumentDetailDto, type EnvelopeDetailDto, MAX_UPLOAD_BYTES } from '@/shared';
import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, use, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Folder, Paper } from '@/components/art/folder';
import { api, errorMessage, uploadFile } from '@/lib/api';
import { refreshDocuments } from '@/lib/hooks';

type Then = (doc: DocumentDetailDto) => void | Promise<void>;
const Ctx = createContext<{ pick: (then?: Then) => void; target: { current: Then | null } }>({ pick: () => {}, target: { current: null } });
export const useUpload = () => use(Ctx);
/** While a page is open, files dropped on it go to that page. */
export function useUploadTarget(then: Then | null) {
  const { target } = use(Ctx);
  useEffect(() => { target.current = then; return () => { target.current = null; }; }, [target, then]);
}
/** Starts an envelope from an upload. */
const ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.rtf,.jpg,.jpeg,.png,.webp';
const READABLE = new RegExp(`(${ACCEPT.replaceAll('.', '\\.').replaceAll(',', '|')})$`, 'i');
export function useSendNew(template = false) {
  const router = useRouter(), { pick } = useUpload();
  return () => pick(async (doc) => { const env = await api<EnvelopeDetailDto>('/envelopes', { method: 'POST', body: { documentId: doc.id, template } }); router.push(`/envelopes/${env.id}`); });
}

export function UploadProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [active, setActive] = useState<{ name: string; progress: number } | null>(null);
  const busy = useRef(false);
  const target = useRef<Then | null>(null), once = useRef<Then | null>(null);

  async function start(files: File[], then: Then | null) {
    const file = files[0];
    if (!file || busy.current) return;
    if (files.length > 1) return void toast.error('Upload one file at a time. You can combine documents later.');
    if (file.size > MAX_UPLOAD_BYTES) return void toast.error('This file is over the 50 MB limit.');
    if (!READABLE.test(file.name) && file.type !== 'application/pdf') return void toast.error('We cannot read this kind of file. Use a PDF, Word, Excel, PowerPoint, JPEG or PNG file.');
    busy.current = true;
    setActive({ name: file.name, progress: 0 });
    try {
      const doc = await uploadFile<DocumentDetailDto>(file, (progress) => setActive({ name: file.name, progress }));
      if (then) await then(doc); else router.push(`/documents/${doc.id}`);
      void refreshDocuments();
    } catch (e) { toast.error(errorMessage(e)); }
    finally { busy.current = false; setActive(null); }
  }
  const startRef = useRef(start);
  startRef.current = start;

  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => { if (hasFiles(e)) { e.preventDefault(); depth++; setDragging(true); } };
    const over = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const leave = (e: DragEvent) => { if (hasFiles(e) && --depth <= 0) { depth = 0; setDragging(false); } };
    const drop = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; setDragging(false); void startRef.current([...e.dataTransfer!.files], target.current); };
    const all = { dragenter: enter, dragover: over, dragleave: leave, drop } as const;
    for (const [k, f] of Object.entries(all)) window.addEventListener(k, f as EventListener);
    return () => { for (const [k, f] of Object.entries(all)) window.removeEventListener(k, f as EventListener); };
  }, []);

  return (
    <Ctx value={{ target, pick: (then) => { once.current = then ?? null; input.current?.click(); } }}>
      {children}
      <input ref={input} type="file" accept={`application/pdf,${ACCEPT}`} className="hidden" aria-label="Choose a file" onChange={(e) => { void start([...(e.target.files ?? [])], once.current ?? target.current); e.target.value = ''; }} />
      {(dragging || active) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-frame/85 p-4 backdrop-blur-sm" role="status">
          <div className="flex w-full max-w-sm animate-enter flex-col items-center gap-5 rounded-panel bg-raised p-10 text-center shadow-lift">
            <Folder tone="blue" papers={<div className="transition-transform duration-500 ease-enter" style={{ transform: `translateY(${active ? -14 + active.progress * 30 : -22}px)` }}><Paper className="left-14 w-24" /></div>} />
            <p className="max-w-full truncate text-lg font-medium">{active ? active.name : 'Drop your file here'}</p>
            {active && <div className="h-1.5 w-full overflow-hidden rounded-full bg-segment"><div className="h-full origin-left bg-primary transition-transform duration-200" style={{ transform: `scaleX(${active.progress})` }} /></div>}
            <p className="text-sm text-muted-foreground">{active ? (active.progress < 1 ? 'Uploading' : (/\.pdf$/i.test(active.name) ? 'Checking your PDF' : 'Turning it into a PDF')) : 'PDF, Word, Excel, PowerPoint or a picture. Up to 50 MB'}</p>
          </div>
        </div>
      )}
    </Ctx>
  );
}
