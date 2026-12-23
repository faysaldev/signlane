import type { PDFDocumentProxy } from 'pdfjs-dist';

/** A part of a page in percent, from its top left corner as people see it. */
export interface Box { xPct: number; yPct: number; wPct: number; hPct: number }
/** Where the words on a page are. Lines to write on do not count, because fields belong there. */
export async function textBoxes(pdf: PDFDocumentProxy, n: number): Promise<Box[]> {
  const page = await pdf.getPage(n), view = page.getViewport({ scale: 1 }), { items } = await page.getTextContent();
  return items.flatMap((i): Box[] => {
    if (!('str' in i) || !/[\p{L}\p{N}]/u.test(i.str)) return [];
    const [a, b, c, d, e, f] = i.transform as number[], h = i.height || Math.hypot(c!, d!), len = Math.hypot(a!, b!) || 1, ux = a! / len, uy = b! / len;
    // The four corners of the words, which may be turned.
    const corners = [[0, -h * 0.2], [i.width, -h * 0.2], [i.width, h * 0.8], [0, h * 0.8]].map(([x, y]) => view.convertToViewportPoint(e! + ux * x! - uy * y!, f! + uy * x! + ux * y!) as [number, number]);
    const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]), l = Math.min(...xs), t = Math.min(...ys);
    return [{ xPct: (l / view.width) * 100, yPct: (t / view.height) * 100, wPct: ((Math.max(...xs) - l) / view.width) * 100, hPct: ((Math.max(...ys) - t) / view.height) * 100 }];
  });
}
export const overlaps = (a: Box, b: Box, gap = 0) => a.xPct < b.xPct + b.wPct && b.xPct < a.xPct + a.wPct && a.yPct < b.yPct + b.hPct + gap && b.yPct < a.yPct + a.hPct + gap;
/** Whether a field hides a good part of some words, more than just touching them. */
export const covers = (f: Box, words: Box[]) => words.some((w) => {
  const x = Math.min(f.xPct + f.wPct, w.xPct + w.wPct) - Math.max(f.xPct, w.xPct), y = Math.min(f.yPct + f.hPct, w.yPct + w.hPct) - Math.max(f.yPct, w.yPct);
  return x > 1 && y > w.hPct * 0.35;
});
/** The free height closest to where someone is looking. Fields must never sit on each other, words are avoided when there is room. */
export function freeSpot(want: Box, fields: Box[], words: Box[]): number {
  const open = (y: number, all: Box[]) => !all.some((b) => overlaps({ ...want, yPct: y }, b, 1.5)), room = 100 - want.hPct;
  for (const strict of [true, false]) for (let step = 0; step <= 100; step += 0.5) for (const y of [want.yPct + step, want.yPct - step]) {
    if (y < 0 || y > room) continue;
    if (open(y, fields) && (!strict || !covers({ ...want, yPct: y }, words))) return y;
  }
  return want.yPct;
}
