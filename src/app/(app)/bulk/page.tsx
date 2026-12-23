'use client';
import { type BulkJobDto, type BulkPreviewDto, toCsv } from '@/shared';
import { DownloadSimpleIcon, FileCsvIcon, WarningCircleIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { bodyRow, box, Empty, headRow, LoadError, Loading, nth, saveCsv, SelectField, Upgrade, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { FormField, FormProblem } from '@/components/form';
import { Button } from '@/components/ui/button';
import { api, errorMessage, json } from '@/lib/api';
import { dateTime, plural } from '@/lib/format';
import { useEnvelopes } from '@/lib/hooks';

/** Excel saves CSV files as UTF-8 or, on older versions, in the Windows character set. */
async function readText(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}
export default function BulkPage() {
  const on = useFeature('bulk'), jobs = useSWR<{ items: BulkJobDto[] }>('/bulk', api, { refreshInterval: (d) => (d?.items.some((j) => j.status === 'RUNNING') ? 2000 : 0) });
  const ready = !!useEnvelopes({ template: 1, pageSize: 100 }).data || !on; // the part above decides where this one starts
  return (
    <PageFrame title="Bulk send">
      {on ? <NewBulk /> : <Upgrade feature="bulk" />}
      {(on || !!jobs.data?.items.length) && ready && <section className="space-y-4"><h2 className="text-2xl">Earlier sends</h2>
        {jobs.error && !jobs.data ? <LoadError error={jobs.error} retry={() => void jobs.mutate()} /> : !jobs.data ? <Loading rows={2} /> : !jobs.data.items.length ? <p className="text-sm text-muted-foreground">Nothing sent in bulk yet.</p>
          : <ul className="space-y-2">{jobs.data.items.map((j, i) => <li key={j.id} style={nth(i)} className="stagger animate-enter"><Link href={`/bulk/${j.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-tile px-4 py-3 text-sm transition-shadow duration-200 hover:border-panel hover:shadow-lift"><span className="min-w-0"><span className="block truncate font-medium">{j.name}</span><span className="text-xs text-muted-foreground">{dateTime(j.createdAt)}</span></span><span className="text-muted-foreground">{j.status === 'RUNNING' ? `Sending, ${j.sent + j.failed} of ${j.total}` : `${j.sent} sent`}{j.failed > 0 && `, ${j.failed} with a problem`}</span></Link></li>)}</ul>}
      </section>}
    </PageFrame>
  );
}
function NewBulk() {
  const router = useRouter(), templates = useEnvelopes({ template: 1, pageSize: 100 }).data?.items;
  const [template, setTemplate] = useState(''), [file, setFile] = useState<{ name: string; csv: string } | null>(null), [title, setTitle] = useState('');
  const [preview, setPreview] = useState<BulkPreviewDto | null>(null), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { setTemplate(new URLSearchParams(location.search).get('template') ?? ''); }, []);
  const chosen = templates?.find((t) => t.id === template), columns = useSWR<{ columns: string[] }>(chosen ? `/bulk/columns/${template}` : null, api);
  async function check(t: string, f: { name: string; csv: string }) {
    setBusy(true); setProblem(''); setPreview(null);
    try { setPreview(await api<BulkPreviewDto>('/bulk/preview', json({ templateId: t, csv: f.csv }))); } catch (e) { setProblem(errorMessage(e)); }
    setBusy(false);
  }
  async function pick(f: File | undefined) {
    if (!f) return;
    if (f.size > 3_000_000) return setProblem('This file is over the 3 MB limit. Split it into smaller files.');
    const next = { name: f.name, csv: await readText(f) }; setFile(next); setTitle(f.name.replace(/\.\w+$/, '').slice(0, 200) || 'Bulk send'); void check(template, next);
  }
  if (!templates) return <Loading rows={3} />;
  if (!templates.length) return <Empty title="Bulk send starts from a template" text="Make a template with one open role. Each line of your file fills it for one person."><Button asChild><Link href="/templates">Go to templates</Link></Button></Empty>;
  const left = preview?.documentsLeft ?? null, over = left !== null && !!preview && preview.good > left;
  return (
    <section className={box}>
      <div><h2 className="text-xl">Send to many people at once</h2><p className="mt-1 text-sm text-muted-foreground">Each line of your file becomes its own envelope. Up to 1,000 lines.</p></div>
      <div className="grid gap-4 sm:max-w-md"><SelectField label="Template" value={chosen ? template : ''} onChange={(e) => { setTemplate(e.target.value); setPreview(null); setProblem(''); if (file && e.target.value) void check(e.target.value, file); }}><option value="" disabled>Choose a template</option>{templates?.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</SelectField></div>
      {chosen && columns.data && <div className="animate-enter space-y-4">
        <p className="text-sm">Your file needs these columns: <strong className="font-medium">{columns.data.columns.join(', ') || 'none'}</strong></p>
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => saveCsv({ name: `${chosen.title}.csv`, csv: toCsv([columns.data!.columns]) })}><DownloadSimpleIcon />Get an empty file</Button>
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-shadow duration-200 focus-within:ring-[3px] focus-within:ring-ring/50 hover:shadow-glow"><FileCsvIcon size={17} />{file ? 'Choose another file' : 'Choose a CSV file'}<input type="file" accept=".csv,text/csv" className="sr-only" disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} /></label></div>
      </div>}
      <FormProblem>{problem}</FormProblem>
      {busy && !preview && <Loading rows={3} />}
      {preview && <div className="animate-enter space-y-4">
        <p role="status" className="text-sm"><strong className="font-medium">{plural(preview.good, 'line')} ready to send</strong>{preview.bad > 0 && <>, {plural(preview.bad, 'line')} with a problem. Those are left out, and you can download them afterwards.</>}</p>
        {over && <p className="rounded-xl bg-panel p-3 text-sm">Your plan has {plural(left!, 'document')} left this month, so some lines would not be sent.</p>}
        <div tabIndex={0} role="region" aria-label="Preview of the file" className="max-h-96 overflow-auto rounded-2xl border bg-panel"><table className="w-full min-w-max border-separate border-spacing-0 text-sm"><thead className="sticky top-0"><tr className={headRow}><th scope="col" className="px-4">Line</th><th scope="col" className="px-4">Check</th>{preview.columns.map((c) => <th key={c.name} scope="col" className="px-4">{c.name}{!c.use && ' (not used)'}</th>)}</tr></thead>
          <tbody>{preview.rows.map((r) => <tr key={r.line} className="[&>td]:h-11 [&>td]:border-b [&>td]:px-4"><td className="tabular-nums">{r.line}</td><td className="max-w-80">{r.error ? <span className="flex items-center gap-1.5 text-destructive"><WarningCircleIcon size={16} className="shrink-0" />{r.error}</span> : 'Ready'}</td>{preview.columns.map((c, i) => <td key={c.name} className="max-w-60 truncate">{r.cells[i]}</td>)}</tr>)}</tbody></table></div>
        {preview.good + preview.bad > preview.rows.length && <p className="text-xs text-muted-foreground">Showing {preview.rows.length} of {preview.good + preview.bad} lines. Lines with a problem come first.</p>}
        <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setProblem(''); try { const j = await api<{ id: string }>('/bulk', json({ templateId: template, name: title, csv: file!.csv })); toast('Sending has started. You can leave this page.'); router.push(`/bulk/${j.id}`); } catch (x) { setProblem(errorMessage(x)); setBusy(false); } }}><div className="w-full sm:w-72"><FormField label="Name of this send" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></div><Button type="submit" disabled={busy || !preview.good}>{busy ? 'One moment' : `Send ${plural(preview.good, 'envelope')}`}</Button></form>
      </div>}
    </section>
  );
}
