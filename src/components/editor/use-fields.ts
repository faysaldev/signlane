'use client';
import type { FieldInput } from '@/shared';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { toast } from 'sonner';
import { api, ApiError, errorMessage } from '@/lib/api';

interface State { fields: FieldInput[]; past: FieldInput[][]; future: FieldInput[][]; before: FieldInput[] | null; selected: string[] }
type Action =
  | { t: 'change'; fields: FieldInput[]; select?: string[] }
  | { t: 'preview'; fields: FieldInput[] } // during a drag; becomes one undo step on commit
  | { t: 'commit' } | { t: 'undo' } | { t: 'redo' }
  | { t: 'select'; ids: string[] };
const LIMIT = 100;
function reduce(s: State, a: Action): State {
  const keep = (fields: FieldInput[], ids: string[]) => ids.filter((id) => fields.some((f) => f.id === id));
  switch (a.t) {
    case 'change': return { fields: a.fields, past: [...s.past, s.fields].slice(-LIMIT), future: [], before: null, selected: a.select ?? keep(a.fields, s.selected) };
    case 'preview': return { ...s, fields: a.fields, before: s.before ?? s.fields };
    case 'commit': return s.before ? { ...s, past: [...s.past, s.before].slice(-LIMIT), future: [], before: null } : s;
    case 'undo': { const p = s.past.at(-1); return p && !s.before ? { ...s, fields: p, past: s.past.slice(0, -1), future: [s.fields, ...s.future], selected: keep(p, s.selected) } : s; }
    case 'redo': { const n = s.future[0]; return n && !s.before ? { ...s, fields: n, past: [...s.past, s.fields], future: s.future.slice(1), selected: keep(n, s.selected) } : s; }
    case 'select': return { ...s, selected: a.ids };
  }
}
/** Saves still running after an editor closed. Reopening the document waits for them. */
export const pendingSaves = new Map<string, Promise<unknown>>();
export type SaveState = 'saved' | 'saving' | 'error' | 'conflict';

/** Field state with undo and redo, saved to the server shortly after each change. */
export function useFields(doc: { id: string; fields: FieldInput[]; revision: number }, path = `/documents/${doc.id}/fields`) {
  const [state, dispatch] = useReducer(reduce, { fields: doc.fields, past: [], future: [], before: null, selected: [] });
  const [save, setSave] = useState<{ state: SaveState; message?: string }>({ state: 'saved' });
  const latest = useRef(state.fields); latest.current = state.fields;
  const savedFields = useRef(doc.fields), revision = useRef(doc.revision), running = useRef<Promise<void> | null>(null), stopped = useRef(false);

  /** Saves until the server has the newest fields. Only one request runs at a time. */
  const flush = useCallback((): Promise<void> => {
    if (running.current) return running.current;
    if (savedFields.current === latest.current || stopped.current) return Promise.resolve();
    const run = (async () => {
      try {
        while (savedFields.current !== latest.current && !stopped.current) {
          const sending = latest.current;
          setSave({ state: 'saving' });
          revision.current = (await api<{ revision: number }>(path, { method: 'PUT', body: { revision: revision.current, fields: sending } })).revision;
          savedFields.current = sending;
        }
        if (!stopped.current) setSave({ state: 'saved' });
      } catch (e) {
        const conflict = e instanceof ApiError && e.status === 409;
        if (conflict) stopped.current = true;
        setSave({ state: conflict ? 'conflict' : 'error', message: errorMessage(e) });
        throw e;
      }
    })().finally(() => { running.current = null; });
    running.current = run;
    return run;
  }, [path]);

  const dragging = state.before !== null;
  useEffect(() => {
    if (dragging || state.fields === savedFields.current || stopped.current) return;
    const t = setTimeout(() => void flush().catch(() => {}), 600);
    return () => clearTimeout(t);
  }, [state.fields, dragging, flush]);
  useEffect(() => {
    if (save.state !== 'error') return;
    const t = setTimeout(() => void flush().catch(() => {}), 5000);
    return () => clearTimeout(t);
  }, [save, flush]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (savedFields.current !== latest.current && !stopped.current) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      const p = flush().catch((e) => { toast.error(`Your last field changes were not saved. ${errorMessage(e)}`); }).finally(() => { if (pendingSaves.get(doc.id) === p) pendingSaves.delete(doc.id); });
      pendingSaves.set(doc.id, p);
    };
  }, [flush, doc.id]);
  return { ...state, dispatch, save, flush, revision };
}
