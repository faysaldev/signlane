'use client';
import type { ReportDto } from '@/shared';
import { DownloadSimpleIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { bodyRow, box, Empty, headRow, LoadError, Loading, nth, saveCsv, Tabs } from '@/components/app/parts';
import { buckets, ReportChart } from '@/components/app/report-chart';
import { PageFrame } from '@/components/app/shell';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
const RANGES = [{ key: 6, label: '7 days' }, { key: 29, label: '30 days' }, { key: 89, label: '90 days' }, { key: 364, label: '12 months' }] as const;
const hours = (h: number | null) => (h === null ? 'None yet' : h < 1 ? 'Under 1 hour' : h < 48 ? `${h} hours` : `${Math.round(h / 2.4) / 10} days`);
export default function ReportsPage() {
  const [range, setRange] = useState({ from: iso(29), to: iso(0) }), q = `from=${range.from}&to=${range.to}`, bad = !range.from || !range.to || range.to < range.from ? 'The last day is before the first.' : Date.parse(range.to) - Date.parse(range.from) > 366 * 86_400_000 ? 'Choose up to one year.' : '';
  const { data, error, mutate } = useSWR<ReportDto>(bad ? null : `/reports?${q}`, api, { keepPreviousData: true });
  const preset = RANGES.find((r) => range.to === iso(0) && range.from === iso(r.key))?.key, date = 'h-10 rounded-lg border bg-panel px-2.5 text-sm', t = data?.total;
  return (
    <PageFrame title="Reports" action={<Button variant="outline" disabled={!data?.rows.length || !!bad} onClick={async () => { try { saveCsv(await api(`/reports/csv?${q}`)); } catch (e) { toast.error(errorMessage(e)); } }}><DownloadSimpleIcon />Download CSV</Button>}>
      <div className="flex flex-wrap items-center gap-3"><Tabs<number | undefined> label="Period" value={preset} onChange={(d) => setRange({ from: iso(d!), to: iso(0) })} items={RANGES} />
        <label className="flex items-center gap-2 text-sm">From<input type="date" className={date} max={iso(0)} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label><label className="flex items-center gap-2 text-sm">to<input type="date" className={date} max={iso(0)} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label></div>
      {bad ? <p role="alert" className="text-sm text-destructive">{bad}</p> : error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data || !t ? <Loading /> : !data.rows.length ? <Empty title="Nothing sent in this period" text="Choose a longer period, or come back after your team has sent something." /> : <>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">{([['Sent', t.sent], ['Completed', t.completed], ['Declined', t.declined], ['Average time to complete', hours(t.hoursToComplete)]] as const).map(([k, v], i) => <div key={k} style={nth(i)} className="stagger flex animate-enter flex-col justify-between gap-2 rounded-card border bg-tile p-5"><dt className="text-sm text-muted-foreground">{k}</dt><dd className="text-2xl font-medium">{v}</dd></div>)}</dl>
        <section className={box}><div><h2 className="text-xl">Envelopes over time</h2><p className="mt-1 text-sm text-muted-foreground">Counted on the day they were sent. A completed envelope counts on that same day.</p></div><ReportChart key={q} days={data.days} from={range.from} to={range.to} />
          <details><summary className="w-fit cursor-pointer rounded text-sm font-medium">Show these numbers as a table</summary><div tabIndex={0} role="region" aria-label="Envelopes over time" className="mt-3 max-h-72 overflow-auto rounded-2xl bg-panel"><table className="w-full text-sm"><thead><tr className="text-left [&>th]:p-3 [&>th]:font-medium"><th scope="col">Period</th><th scope="col">Sent</th><th scope="col">Completed</th></tr></thead><tbody>{buckets(data.days, range.from, range.to).map((b) => <tr key={b.long} className="border-t [&>td]:p-3"><td>{b.long}</td><td>{b.sent}</td><td>{b.completed}</td></tr>)}</tbody></table></div></details></section>
        <section className="space-y-4"><h2 className="text-2xl">By person</h2><div tabIndex={0} role="region" aria-label="By person" className="overflow-x-auto"><table className="w-full min-w-150 border-separate border-spacing-0 text-sm"><thead><tr className={headRow}><th scope="col" className="rounded-l-xl pl-4">Name</th><th scope="col">Sent</th><th scope="col">Completed</th><th scope="col">Declined</th><th scope="col">Waiting</th><th scope="col" className="rounded-r-xl">Average time</th></tr></thead><tbody>{data.rows.map((r, i) => <tr key={r.userId} style={nth(i)} className={bodyRow}><td className="max-w-60 truncate pl-4 pr-3 font-medium">{r.name}</td><td>{r.sent}</td><td>{r.completed}</td><td>{r.declined}</td><td>{r.waiting}</td><td>{hours(r.hoursToComplete)}</td></tr>)}</tbody></table></div></section></>}
    </PageFrame>
  );
}
