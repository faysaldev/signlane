'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useNotifications } from '@/lib/hooks';

/** Shows news as it arrives, such as a client opening a proposal. News from before this page was opened stays in the bell. */
export function LiveAlerts() {
  const router = useRouter(), items = useNotifications().data?.items, known = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!items) return;
    const seen = known.current;
    if (seen) for (const n of items.filter((n) => !n.read && !seen.has(n.id)).slice(0, 3)) toast(n.text, { id: n.id, duration: 8000, action: { label: 'Open', onClick: () => router.push(n.path) } });
    known.current = new Set([...(seen ?? []), ...items.map((n) => n.id)]);
  }, [items, router]);
  return null;
}
