'use client';
import { useEffect, useState } from 'react';

/** Whether the same thing is open for editing in another tab of this browser. */
export function useOtherTab(id: string): boolean {
  const [others, setOthers] = useState<string[]>([]);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const me = crypto.randomUUID(), channel = new BroadcastChannel(`editing:${id}`), say = (type: 'hello' | 'here' | 'bye') => channel.postMessage({ type, from: me });
    channel.onmessage = (e: MessageEvent<{ type: string; from: string }>) => {
      const { type, from } = e.data;
      if (type === 'hello') say('here');
      setOthers((all) => (type === 'bye' ? all.filter((x) => x !== from) : all.includes(from) ? all : [...all, from]));
    };
    const leave = () => say('bye'), back = (e: PageTransitionEvent) => { if (e.persisted) { setOthers([]); say('hello'); } };
    say('hello'); window.addEventListener('pagehide', leave); window.addEventListener('pageshow', back);
    return () => { leave(); channel.close(); window.removeEventListener('pagehide', leave); window.removeEventListener('pageshow', back); };
  }, [id]);
  return others.length > 0;
}
