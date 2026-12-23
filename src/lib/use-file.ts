'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface FileState { url?: string; /** From 0 to 1, when the size is known. */ progress: number | null; error: unknown; retry: () => void }
/** Loads a file for the page viewer and says how far it is. A new key means another file. */
export function useFile(key: string, load: (progress: (n: number) => void) => Promise<string>): FileState {
  const [state, setState] = useState<{ key: string; url?: string; progress: number | null; error: unknown }>({ key, progress: null, error: null }), [round, setRound] = useState(0);
  const run = useRef(load); run.current = load;
  useEffect(() => {
    let on = true;
    setState({ key, progress: null, error: null });
    run.current((n) => on && setState((s) => ({ ...s, progress: n }))).then((url) => on && setState({ key, url, progress: 1, error: null }), (error: unknown) => on && setState({ key, progress: null, error }));
    return () => { on = false; };
  }, [key, round]);
  const retry = useCallback(() => setRound((n) => n + 1), []);
  // The first render after a change still holds the file from before.
  return state.key === key ? { ...state, retry } : { progress: null, error: null, retry };
}
