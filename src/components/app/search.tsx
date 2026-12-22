'use client';
import type { SearchDto } from '@/shared';
import { FileTextIcon, MagnifyingGlassIcon, PaperPlaneTiltIcon, StackIcon, UserIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { envelopeStatus, StatusPill } from '@/components/status';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { useDocuments } from '@/lib/hooks';

export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} aria-describedby={undefined} className="top-[20%] translate-y-0 gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Search</DialogTitle>
        {open && <Results close={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
function Results({ close }: { close: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState(''), [late, setLate] = useState(''), [at, setAt] = useState(0);
  useEffect(() => { const t = setTimeout(() => setLate(q.trim()), 180); return () => clearTimeout(t); }, [q]);
  const { data } = useSWR<SearchDto>(late ? `/search?q=${encodeURIComponent(late)}` : null, api, { keepPreviousData: true });
  const recent = useDocuments({ pageSize: 6 }).data?.items ?? [];
  const items = !q.trim() ? recent.map((d) => ({ key: d.id, icon: FileTextIcon, title: d.name, note: '' as string | null, href: d.envelope ? `/envelopes/${d.envelope.id}` : `/documents/${d.id}`, pill: null }))
    : !data ? [] : [
      ...data.envelopes.map((e) => ({ key: e.id, icon: e.status === 'TEMPLATE' ? StackIcon : PaperPlaneTiltIcon, title: e.title, note: null, href: `/envelopes/${e.id}`, pill: envelopeStatus(e.status) })),
      ...data.documents.filter((d) => !d.envelopeId || d.snippet).map((d) => ({ key: d.id, icon: FileTextIcon, title: d.name, note: d.snippet, href: `/documents/${d.id}`, pill: null })),
      ...data.contacts.map((c) => ({ key: c.id, icon: UserIcon, title: c.name, note: c.email, href: '/contacts', pill: null })),
    ];
  const go = (i: number) => { const d = items[i]; if (d) { close(); router.push(d.href); } };
  useEffect(() => { document.getElementById(`result-${at}`)?.scrollIntoView({ block: 'nearest' }); }, [at]);
  return (
    <>
      <div className="flex items-center gap-3 border-b px-5">
        <MagnifyingGlassIcon size={18} className="text-muted-foreground" />
        <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} placeholder="Search names, people, tags and text" aria-label="Search names, people, tags and text" role="combobox" aria-expanded aria-controls="search-results" aria-activedescendant={items[at] ? `result-${at}` : undefined} className="h-14 min-w-0 flex-1 bg-transparent outline-none"
          onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(at + 1, items.length - 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(at - 1, 0)); } if (e.key === 'Enter' && late === q.trim()) go(at); }} />
      </div>
      <ul id="search-results" role="listbox" aria-label="Results" className="max-h-96 overflow-y-auto p-2">
        {items.map((d, i) => (
          <li key={d.key} id={`result-${i}`} role="option" aria-selected={i === at} onMouseEnter={() => setAt(i)} onClick={() => go(i)} className={cn('flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm', i === at && 'bg-segment')}>
            <d.icon size={18} className="shrink-0 text-menu" /><span className="min-w-0 flex-1"><span className="block truncate">{d.title}</span>{d.note && <span className="block truncate text-xs text-menu">{d.note}</span>}</span>{d.pill && <StatusPill {...d.pill} />}
          </li>
        ))}
      </ul>
      {!items.length && q.trim() && data && late === q.trim() && <p role="status" className="px-3 pb-8 pt-4 text-center text-sm text-muted-foreground">Nothing matches that.</p>}
    </>
  );
}
