import type { OfflineAnswers, SignViewDto } from '@/shared';
import { useEffect, useState } from 'react';
import { api, ApiError, json } from './api';

/** Finished answers that wait on this device for a connection. Only answers and drawn signatures are here, never a document, and they go away once the server has them. */
export interface Held { id: string; title: string; sender: string; body: OfflineAnswers; /** The server said no for good, in its own words. */ problem?: string; /** The login ran out, so the link has to be opened again. */ link?: boolean }
const STORE = 'waiting', CHANGED = 'signlane:waiting';
const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('signlane', 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function use<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await open();
  try { return await new Promise<T>((ok, no) => { const tx = d.transaction(STORE, mode), r = fn(tx.objectStore(STORE)); tx.oncomplete = () => ok(r.result); tx.onerror = tx.onabort = () => no(tx.error); }); } finally { d.close(); }
}
const changed = () => window.dispatchEvent(new Event(CHANGED));
export const listHeld = () => use<Held[]>('readonly', (s) => s.getAll() as IDBRequest<Held[]>).catch(() => []);
export async function hold(h: Held): Promise<void> { await use('readwrite', (s) => s.put(h)); changed(); }
export async function dropHeld(id: string): Promise<void> { await use('readwrite', (s) => s.delete(id)); changed(); }
export const unreachable = (e: unknown) => e instanceof ApiError && e.code === 'UNREACHABLE';

let busy: Promise<void> | null = null;
/** Sends everything that waits. Safe to call at any time and from many tabs, because the server counts each set of answers once. */
export const sendHeld = () => (busy ??= (async () => {
  for (const h of await listHeld()) {
    if (h.problem) continue;
    try { await api(`/sign/${h.id}/offline`, json(h.body)); await dropHeld(h.id); }
    catch (e) {
      if (!(e instanceof ApiError) || e.code === 'UNREACHABLE' || e.status === 429 || e.status >= 500) continue;
      if (e.status === 401 || e.status === 403) { if (!h.link) await hold({ ...h, link: true }); continue; }
      // The answers may have arrived before the connection broke.
      const now = await api<SignViewDto>(`/sign/${h.id}`).catch(() => null);
      if (now?.state === 'DONE' || now?.state === 'COMPLETED') await dropHeld(h.id); else await hold({ ...h, problem: e.message });
    }
  }
})().finally(() => { busy = null; }));
/** undefined until the device was asked. */
export function useHeld(): Held[] | undefined {
  const [items, set] = useState<Held[]>(), waits = !!items?.some((h) => !h.problem);
  useEffect(() => { let on = true; const read = () => void listHeld().then((l) => { if (on) set(l); }); read(); void sendHeld(); window.addEventListener(CHANGED, read); return () => { on = false; window.removeEventListener(CHANGED, read); }; }, []);
  useEffect(() => { if (!waits) return; const go = () => void sendHeld(), t = setInterval(go, 5000); window.addEventListener('online', go); return () => { clearInterval(t); window.removeEventListener('online', go); }; }, [waits]);
  return items;
}
