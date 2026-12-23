import type { FieldAnswer, SignViewDto } from '@/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, json } from '@/lib/api';

export interface Answer { value: string | null; signatureId: string | null; fileId: string | null }
type Answers = Record<string, Answer>;
const toValue = ([key, a]: [string, Answer]): FieldAnswer => { const [documentId, fieldId] = key.split(':') as [string, string]; return { documentId, fieldId, value: a.value?.slice(0, 1000) ?? null, signatureId: a.signatureId, fileId: a.fileId }; };
/**
 * What the signer filled in. Changes go to the server shortly after they are made, so the person can go on later or on another device.
 * What the server does not have yet waits in this tab, which covers a lost connection.
 */
export function useAnswers(id: string, view: SignViewDto, off = false, /** Signatures drawn without a connection. The server does not know them yet. */ local?: ReadonlyMap<string, unknown>) {
  const store = `sign:${id}`, waiting = useRef<Answers>({}), sending = useRef<Promise<void> | null>(null), closed = useRef(off), [state, setState] = useState<'idle' | 'saved' | 'failed'>(view.draft.length ? 'saved' : 'idle');
  const [answers, set] = useState<Answers>(() => {
    const known = new Set([...view.signatures, ...view.files].map((s) => s.id)), fields = new Set(view.documents.flatMap((d) => d.fields.map((f) => `${d.id}:${f.id}`)));
    const good = (all: Answers) => Object.fromEntries(Object.entries(all).filter(([k, a]) => fields.has(k) && (!a.signatureId || known.has(a.signatureId)) && (!a.fileId || known.has(a.fileId))));
    if (!off) try { waiting.current = good(JSON.parse(sessionStorage.getItem(store) ?? '{}') as Answers); } catch { /* storage can be switched off */ }
    return { ...good(Object.fromEntries(view.draft.map(({ documentId, fieldId, ...a }) => [`${documentId}:${fieldId}`, a]))), ...waiting.current };
  });
  const keep = useCallback(() => { if (off) return; try { if (Object.keys(waiting.current).length) sessionStorage.setItem(store, JSON.stringify(waiting.current)); else sessionStorage.removeItem(store); } catch { /* storage can be switched off */ } }, [store, off]);
  const flush = useCallback(async (): Promise<void> => {
    if (sending.current) return sending.current;
    const batch = { ...waiting.current }, values = Object.entries(batch).filter(([, a]) => !a.signatureId || !local?.has(a.signatureId)).map(toValue);
    if (closed.current || !values.length) return;
    sending.current = (async () => {
      try {
        await api(`/sign/${id}/draft`, { ...json({ values }), keepalive: true });
        for (const [k, a] of Object.entries(batch)) if (waiting.current[k] === a && !(a.signatureId && local?.has(a.signatureId))) delete waiting.current[k];
        keep(); setState('saved');
      } catch (e) {
        // The request was finished, stopped or passed on. The page itself finds out at the next step.
        if (e instanceof ApiError && [401, 409, 410].includes(e.status)) closed.current = true; else setState('failed');
      }
    })().finally(() => { sending.current = null; });
    return sending.current;
  }, [id, keep, local]);
  const change = useCallback((more: Answers) => { Object.assign(waiting.current, more); keep(); set((x) => ({ ...x, ...more })); }, [keep]);
  useEffect(() => { if (!view.consented) return; const t = setTimeout(() => void flush(), 700); return () => clearTimeout(t); }, [answers, view.consented, flush]);
  // Covers a change made while an earlier one was being sent, and a lost connection.
  useEffect(() => { const t = setInterval(() => { if (view.consented) void flush(); }, 4000); return () => clearInterval(t); }, [view.consented, flush]);
  useEffect(() => { const hide = () => { if (document.visibilityState === 'hidden' && view.consented) void flush(); }; document.addEventListener('visibilitychange', hide); return () => document.removeEventListener('visibilitychange', hide); }, [view.consented, flush]);
  /** Nothing may be saved after the final answers were sent. */
  const stop = useCallback(async () => { closed.current = true; await sending.current; }, []);
  const again = useCallback(() => { closed.current = false; }, []);
  const clear = useCallback(() => { waiting.current = {}; keep(); }, [keep]);
  return { answers, change, state, stop, again, clear };
}
