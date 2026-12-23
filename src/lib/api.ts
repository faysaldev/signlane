import type { ApiErrorDto } from '@/shared';

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly fields: Record<string, string> = {}) { super(message); }
}
export function toError(status: number, text: string): ApiError {
  try { const { error } = JSON.parse(text) as ApiErrorDto; return new ApiError(status, error.code, error.message, error.fields); }
  catch { return new ApiError(status, 'UNREACHABLE', 'We could not reach the server. Check your connection and try again.'); }
}
/** Inside another site browsers block cookies, so the session travels in a header there. */
let embed: string | null = null;
export const setEmbedSession = (session: string | null) => { embed = session; };
const embedHeader = (): Record<string, string> => (embed ? { 'X-Embed-Session': embed } : {});
export async function api<T = void>(path: string, opts: { method?: string; body?: unknown; /** Lets the request finish when the page is closed. */ keepalive?: boolean } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method: opts.method ?? 'GET', keepalive: opts.keepalive && JSON.stringify(opts.body ?? null).length < 60_000, headers: { ...embedHeader(), ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}) });
  } catch { throw toError(0, ''); }
  const text = await res.text();
  if (!res.ok) throw toError(res.status, text);
  return (text ? JSON.parse(text) : undefined) as T;
}
/** XMLHttpRequest, because fetch cannot report upload progress. */
export function uploadFile<T>(file: File, onProgress: (fraction: number) => void = () => {}, path = '/documents'): Promise<T> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', `/api${path}`);
    for (const [k, v] of Object.entries(embedHeader())) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => (x.status < 300 ? resolve(JSON.parse(x.responseText) as T) : reject(toError(x.status, x.responseText)));
    x.onerror = () => reject(toError(0, ''));
    const form = new FormData();
    form.append('file', file);
    x.send(form);
  });
}
export const json = (body: unknown = {}, method = 'POST') => ({ method, body });
export const errorMessage = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');

/** Reads a file in parts, so the page can say how far it is. */
async function withProgress(res: Response, onProgress?: (fraction: number) => void): Promise<Blob> {
  const size = Number(res.headers.get('content-length'));
  if (!onProgress || !size || !res.body) return res.blob();
  const parts: BlobPart[] = [], reader = res.body.getReader();
  for (let got = 0; ;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(parts, { type: res.headers.get('content-type') ?? '' });
    parts.push(value); got += value.length; onProgress(Math.min(1, got / size));
  }
}
const blobs = new Map<string, Promise<string>>();
/** Signed links expire after minutes, so files are downloaded once and kept as local object URLs. */
export function cachedBlobUrl(key: string, getUrl: () => string | Promise<string>, onProgress?: (fraction: number) => void): Promise<string> {
  let p = blobs.get(key);
  if (!p) {
    p = (async () => {
      const res = await fetch(await getUrl());
      if (!res.ok) throw new ApiError(res.status, 'FILE', 'We could not load this file. Please reload the page.');
      return URL.createObjectURL(await withProgress(res, onProgress));
    })();
    p.catch(() => blobs.delete(key));
    blobs.set(key, p);
    // Keep memory bounded: drop the oldest file once there are many.
    if (blobs.size > 40) { const [old, url] = blobs.entries().next().value!; blobs.delete(old); url.then(URL.revokeObjectURL, () => {}); }
  }
  return p;
}
export const fileBlobUrl = (id: string, kind: 'original' | 'final', onProgress?: (fraction: number) => void) =>
  cachedBlobUrl(`${kind}:${id}`, async () => (await api<{ url: string }>(`/documents/${id}/file?kind=${kind}`)).url, onProgress);
export async function downloadFile(id: string, kind: 'original' | 'final'): Promise<void> {
  const { url } = await api<{ url: string }>(`/documents/${id}/file?kind=${kind}&download=1`);
  window.location.assign(url);
}
/** Several documents in one ZIP file. */
export async function downloadZip(ids: string[]): Promise<void> {
  let res: Response;
  try { res = await fetch('/api/documents/zip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) }); } catch { throw toError(0, ''); }
  if (!res.ok) throw toError(res.status, await res.text());
  const a = document.createElement('a'), url = URL.createObjectURL(await res.blob().catch(() => { throw toError(0, ''); }));
  a.href = url; a.download = 'Documents.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
