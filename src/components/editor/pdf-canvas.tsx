'use client';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { createPortal } from 'react-dom';
import { Document, Page } from 'react-pdf';
import { pdfOptions } from './pdf';

export interface CanvasProps { url: string; /** Where a page is drawn: "page:3" or "rail:3". */ slots: Record<string, HTMLElement>; width: (where: string, page: number) => number; text: boolean; links: boolean; onReady: (pdf: PDFDocumentProxy) => void; onBroken: () => void }
/** Draws the pages into their places. It brings the large PDF library along, so it is only loaded once the page around it stands. */
export function PdfCanvas({ url, slots, width, text, links, onReady, onBroken }: CanvasProps) {
  return (
    <Document key={url} file={url} options={pdfOptions} suspense={false} className="hidden" loading="" error="" noData="" externalLinkTarget="_blank" externalLinkRel="noopener noreferrer" onLoadSuccess={(pdf) => onReady(pdf as unknown as PDFDocumentProxy)} onLoadError={onBroken}>
      {Object.entries(slots).map(([key, el]) => {
        const [where, no] = key.split(':'), n = Number(no), w = width(where!, n), small = where === 'rail';
        return w > 0 ? createPortal(<Page pageNumber={n} width={w} renderTextLayer={!small && text} renderAnnotationLayer={!small && links} suspense={false} loading="" />, el, key) : null;
      })}
    </Document>
  );
}
