'use client';
import type { EnvelopeDetailDto, ReadyDto } from '@/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { Loading } from '@/components/app/parts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, errorMessage, json } from '@/lib/api';
import { refreshEnvelopes } from '@/lib/hooks';

/** Examples to start from. Each becomes a normal template that can be changed. */
export function ReadyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter(), [busy, setBusy] = useState(''), { data } = useSWR<{ items: ReadyDto[] }>(open ? '/templates/ready' : null, api, { revalidateOnFocus: false });
  async function add(r: ReadyDto) { setBusy(r.key); try { const t = await api<EnvelopeDetailDto>(`/templates/ready/${r.key}`, json()); void refreshEnvelopes(); router.push(`/envelopes/${t.id}`); } catch (e) { toast.error(errorMessage(e)); setBusy(''); } }
  return <Dialog open={open} onOpenChange={(o) => !o && onClose()}><DialogContent className="max-h-[85dvh] overflow-y-auto"><DialogTitle>Ready made templates</DialogTitle><DialogDescription>These are examples. No lawyer has checked them, and rules differ by country. Have one read them before you use them.</DialogDescription>
    {!data ? <Loading /> : <ul className="space-y-2">{data.items.map((r) => <li key={r.key} className="flex items-center gap-4 rounded-2xl border bg-tile p-4 text-sm"><div className="min-w-0 flex-1"><p className="font-medium">{r.title}</p><p className="text-muted-foreground">{r.text}</p><p className="text-xs text-muted-foreground">{r.roles.join(' and ')}</p></div><Button size="sm" disabled={!!busy} aria-label={`Add ${r.title}`} onClick={() => void add(r)}>{busy === r.key ? 'One moment' : 'Add'}</Button></li>)}</ul>}
  </DialogContent></Dialog>;
}
