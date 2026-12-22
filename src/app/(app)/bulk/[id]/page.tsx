'use client';
import type { BulkJobDto, BulkRowDto } from '@/shared';
import { ArrowLeftIcon, DownloadSimpleIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { bodyRow, headRow, LoadError, Loading, nth, Pager, saveCsv, Tabs } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';

const SHOWN = { WAITING: { status: 'working', label: 'Waiting' }, SENT: { status: 'signed', label: 'Sent' }, FAILED: { status: 'failed', label: 'Not sent' } } as const;
/** Name first, then email, then the rest. */
const rank = (k: string) => (/name/i.test(k) ? 0 : /email/i.test(k) ? 1 : 2);
const summary = (cells: BulkRowDto['cells']) => Object.entries(cells).filter(([, v]) => v).sort(([a], [b]) => rank(a) - rank(b)).slice(0, 3).map(([, v]) => v).join(', ');
export default function BulkJobPage() {
  const { id } = useParams<{ id: string }>(), [view, setView] = useState<'all' | 'failed'>('all'), [page, setPage] = useState(1);
  const { data, error, mutate } = useSWR<{ job: BulkJobDto; rows: BulkRowDto[]; total: number }>(`/bulk/${id}?view=${view}&page=${page}`, api, { keepPreviousData: true, refreshInterval: (d) => (d?.job.status === 'RUNNING' ? 1500 : 0) });
  const j = data?.job, done = j ? j.sent + j.failed : 0;
  return (
    <PageFrame title={j?.name ?? 'Bulk send'}>
      <Link href="/bulk" className="inline-flex items-center gap-2 rounded text-sm text-menu hover:text-foreground"><ArrowLeftIcon />All bulk sends</Link>
      {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !j ? <Loading /> : <>
        <section className="space-y-4 rounded-card border bg-tile p-6">
          <p role="status" className="text-lg font-medium">{j.status === 'RUNNING' ? `Sending ${done} of ${j.total}` : j.failed ? `${j.sent} of ${j.total} sent` : `All ${j.total} sent`}</p>
          <div role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={j.total} aria-valuenow={done} className="h-2 overflow-hidden rounded-full bg-segment"><div className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-500 ease-enter" style={{ transform: `scaleX(${j.total ? done / j.total : 1})` }} /></div>
          {j.failed > 0 && <div className="flex flex-wrap items-center justify-between gap-3"><p className="max-w-lg text-sm text-muted-foreground">Download the lines that were not sent, fix them, and send that file. Nobody gets the same envelope twice.</p><Button variant="outline" onClick={async () => { try { saveCsv(await api(`/bulk/${id}/failed`)); } catch (e) { toast.error(errorMessage(e)); } }}><DownloadSimpleIcon />Get lines not sent</Button></div>}
        </section>
        <Tabs label="Filter lines" value={view} onChange={(v) => { setView(v); setPage(1); }} items={[{ key: 'all', label: 'All', count: j.total }, { key: 'failed', label: 'Not sent', count: j.failed }] as const} />
        <table className="w-full table-fixed border-separate border-spacing-0 text-sm"><thead><tr className={headRow}><th scope="col" className="w-16 rounded-l-xl pl-4">Line</th><th scope="col">Details</th><th scope="col" className="w-28">Status</th><th scope="col" className="hidden w-24 rounded-r-xl sm:table-cell">Action</th></tr></thead>
          <tbody>{data!.rows.map((r, i) => <tr key={r.line} style={nth(i)} className={bodyRow}><td className="pl-4 tabular-nums">{r.line}</td><td className="pr-3">{r.envelopeId ? <Link href={`/envelopes/${r.envelopeId}`} className="block truncate rounded font-medium">{summary(r.cells)}</Link> : <span className="block truncate font-medium">{summary(r.cells)}</span>}{r.error && <span className="block text-xs text-destructive">{r.error}</span>}</td><td><StatusPill {...SHOWN[r.status]} className="border-border bg-white" /></td><td className="hidden sm:table-cell">{r.envelopeId && <Button size="sm" variant="outline" asChild><Link href={`/envelopes/${r.envelopeId}`} aria-label={`View line ${r.line}`}>View</Link></Button>}</td></tr>)}</tbody></table>
        {!data!.rows.length && <p className="text-sm text-muted-foreground">No lines here.</p>}
        <Pager page={page} total={data!.total} size={25} onPage={setPage} /></>}
    </PageFrame>
  );
}
