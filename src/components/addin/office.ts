/** The part of Microsoft's Office.js we use. The script itself comes from Microsoft, as they require. */
export interface MailAttachment { id: string; name: string; size: number; isInline: boolean; attachmentType: string }
interface Result<T> { status: 'succeeded' | 'failed'; value: T; error?: { message: string } }
interface MailItem { attachments?: MailAttachment[]; getAttachmentContentAsync(id: string, cb: (r: Result<{ content: string; format: string }>) => void): void; displayReplyForm(o: { htmlBody: string; attachments: { type: 'file'; name: string; url: string }[] }): void }
interface OfficeFile { size: number; sliceCount: number; getSliceAsync(i: number, cb: (r: Result<{ data: number[] }>) => void): void; closeAsync(cb: () => void): void }
export interface Range { text: string; select(): void; insertText(text: string, where: 'Replace'): Range; expandTo(r: Range): Range }
interface Body { search(text: string, o: { ignoreSpace?: boolean; matchCase?: boolean }): { items: Range[]; load(what: string): void }; insertParagraph(text: string, where: 'End'): Range }
export interface WordContext { document: { body: Body; changeTrackingMode: string }; sync(): Promise<void> }
export interface OfficeApi {
  onReady(): Promise<{ host: string | null }>;
  context: { mailbox?: { item: MailItem | null; addHandlerAsync(type: string, fn: () => void): void }; document?: { url?: string; getFileAsync(type: string, o: object, cb: (r: Result<OfficeFile>) => void): void }; ui?: { openBrowserWindow?(url: string): void } };
}
declare global { interface Window { Office?: OfficeApi; Word?: { run<T>(fn: (c: WordContext) => Promise<T>): Promise<T> } } }

export const OFFICE_JS = 'https://appsforoffice.microsoft.com/lib/1/hosted/office.js';
let ready: Promise<OfficeApi> | null = null;
export const office = () => (ready ??= new Promise<OfficeApi>((ok, no) => {
  // Office.js switches these two off, and the pages here need them.
  const push = history.pushState.bind(history), replace = history.replaceState.bind(history), s = document.createElement('script');
  s.src = OFFICE_JS; s.onerror = () => { ready = null; no(new Error('Office.js did not load')); };
  s.onload = () => { history.pushState = push; history.replaceState = replace; void window.Office!.onReady().then(() => ok(window.Office!)); };
  document.head.append(s);
}));
const ask = <T,>(fn: (cb: (r: Result<T>) => void) => void) => new Promise<T>((ok, no) => fn((r) => (r.status === 'succeeded' ? ok(r.value) : no(new Error(r.error?.message ?? 'Office said no')))));

export async function attachmentFile(o: OfficeApi, a: MailAttachment): Promise<File> {
  const { content, format } = await ask<{ content: string; format: string }>((cb) => o.context.mailbox!.item!.getAttachmentContentAsync(a.id, cb));
  if (format !== 'base64') throw new Error('Not a file');
  return new File([Uint8Array.from(atob(content), (c) => c.charCodeAt(0))], a.name);
}
/** The open Word document, read in parts because Office hands out at most 4 MB at a time. */
export async function wordFile(o: OfficeApi): Promise<File> {
  const f = await ask<OfficeFile>((cb) => o.context.document!.getFileAsync('compressed', { sliceSize: 4_194_304 }, cb)), parts: BlobPart[] = [];
  try { for (let i = 0; i < f.sliceCount; i++) parts.push(new Uint8Array((await ask<{ data: number[] }>((cb) => f.getSliceAsync(i, cb))).data)); } finally { f.closeAsync(() => {}); }
  let name = ''; try { name = decodeURIComponent(o.context.document!.url?.split(/[\\/]/).at(-1) ?? ''); } catch { /* an odd address */ }
  return new File(parts, /\.docx$/i.test(name) ? name : 'Document.docx');
}
const MAX_SEARCH = 200; // Word refuses to look for more than 255 characters
/** Finds a passage, however long, by its first and last words. */
async function find(c: WordContext, quote: string): Promise<Range | null> {
  const clean = quote.replace(/\s+/g, ' ').trim(), look = async (t: string) => { const r = c.document.body.search(t.replace(/\^/g, '^^'), { ignoreSpace: true }); r.load('items'); await c.sync(); return r.items; };
  if (!clean) return null;
  if (clean.length <= MAX_SEARCH) return (await look(clean))[0] ?? null;
  const a = (await look(clean.slice(0, MAX_SEARCH)))[0], b = (await look(clean.slice(-MAX_SEARCH)))[0];
  return a && b ? a.expandTo(b) : null;
}
export const showInWord = (quote: string) => window.Word!.run(async (c) => { const r = await find(c, quote); r?.select(); await c.sync(); return !!r; });
/** Written as a tracked change, so the person accepts or rejects it in Word like any other. */
export const suggestInWord = (quote: string | null, wording: string) => window.Word!.run(async (c) => {
  c.document.changeTrackingMode = 'TrackAll'; await c.sync();
  const r = quote ? await find(c, quote) : null;
  if (quote && !r) return false;
  (r ? r.insertText(wording, 'Replace') : c.document.body.insertParagraph(wording, 'End')).select();
  await c.sync(); return true;
});
export function openInBrowser(o: OfficeApi, path: string): void { const url = location.origin + path; if (o.context.ui?.openBrowserWindow) o.context.ui.openBrowserWindow(url); else window.open(url, '_blank', 'noopener'); }
