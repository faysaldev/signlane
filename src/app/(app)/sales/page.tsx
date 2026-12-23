'use client';
import { CURRENCIES, type Currency, money, type SalesDto } from '@/shared';
import { useState } from 'react';
import useSWR from 'swr';
import { bodyRow, box, Empty, headRow, LoadError, Loading, nth, SelectField, Tabs, Upgrade, useCan, useFeature } from '@/components/app/parts';
import { buckets, ReportChart } from '@/components/app/report-chart';
import { PageFrame } from '@/components/app/shell';
import { api } from '@/lib/api';
import { plural } from '@/lib/format';
import { useSales } from '@/lib/hooks';

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10), RANGES = [{ key: 6, label: '7 days' }, { key: 29, label: '30 days' }, { key: 89, label: '90 days' }, { key: 364, label: '12 months' }] as const;
const rate = (r: number | null) => (r === null ? 'None yet' : `${r}%`);
export default function SalesPage() {
  const on = useFeature('proposals'), all = useCan('reports'), base = useSales(on).data?.currency, [picked, setPicked] = useState<Currency | null>(null), currency = picked ?? base, [days, setDays] = useState<number>(29), from = iso(days), to = iso(0);
  const { data: d, error, mutate } = useSWR<SalesDto>(on && currency ? `/sales/report?from=${from}&to=${to}&currency=${currency}` : null, api, { keepPreviousData: true, refreshInterval: 30_000 });
  const tiles = d && currency && ([['Sent', d.sent, money(d.sentValue, currency)], ['Viewed', d.viewed, d.sent ? `${Math.round((d.viewed / d.sent) * 100)}% of sent` : ''], ['Open', d.open, 'Waiting for an answer'], ['Won', d.won, money(d.wonValue, currency)], ['Lost', d.lost, 'Declined, expired or withdrawn'], ['Close rate', rate(d.closeRate), d.daysToClose === null ? '' : `${plural(d.daysToClose, 'day')} on average`]] as const);
  return <PageFrame title="Sales">{!on ? <Upgrade feature="proposals" /> : <>
    <div className="flex flex-wrap items-center justify-between gap-4"><Tabs<number> label="Period" value={days} onChange={setDays} items={RANGES} />{<SelectField label="Currency" disabled={!currency} value={currency ?? 'USD'} onChange={(e) => setPicked(e.target.value as Currency)} className="flex items-center gap-3 space-y-0">{Object.keys(CURRENCIES).map((c) => <option key={c}>{c}</option>)}</SelectField>}</div>
    {error && !d ? <LoadError error={error} retry={() => void mutate()} /> : !d || !tiles ? <Loading /> : <>
      {d.otherCurrencies.length > 0 && <p className="text-sm text-muted-foreground">These figures are for {currency} only. You also sent proposals in {d.otherCurrencies.join(', ')}.</p>}
      {!d.sent ? <Empty title="Nothing sent in this period" text={all ? 'Choose a longer period, or come back after your team has sent a proposal.' : 'Choose a longer period, or come back after you have sent a proposal.'} /> : <>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3">{tiles.map(([k, v, note], i) => <div key={k} style={nth(i)} className="stagger flex animate-enter flex-col justify-between gap-2 rounded-card border bg-tile p-5"><dt className="text-sm text-muted-foreground">{k}</dt><dd><span className="block text-2xl font-medium tabular-nums">{v}</span><span className="block break-words text-sm text-muted-foreground">{note}</span></dd></div>)}</dl>
        <p className="text-sm text-muted-foreground">Values count monthly and yearly prices for their first year.</p>
        <section className={box}><div><h2 className="text-xl">Proposals over time</h2><p className="mt-1 text-sm text-muted-foreground">Counted on the day they were first sent. A won proposal counts on that same day.</p></div><ReportChart key={`${from}${currency}`} what="Proposals" done="Won" days={d.days} from={from} to={to} />
          <details><summary className="w-fit cursor-pointer rounded text-sm font-medium">Show these numbers as a table</summary><div tabIndex={0} role="region" aria-label="Proposals over time" className="mt-3 max-h-72 overflow-auto rounded-2xl bg-panel"><table className="w-full text-sm"><thead><tr className="text-left [&>th]:p-3 [&>th]:font-medium"><th scope="col">Period</th><th scope="col">Sent</th><th scope="col">Won</th></tr></thead><tbody>{buckets(d.days, from, to).map((b) => <tr key={b.long} className="border-t [&>td]:p-3"><td>{b.long}</td><td>{b.sent}</td><td>{b.completed}</td></tr>)}</tbody></table></div></details></section>
        {all && <section className="space-y-4"><h2 className="text-2xl">By person</h2><div tabIndex={0} role="region" aria-label="By person" className="overflow-x-auto"><table className="w-full min-w-150 border-separate border-spacing-0 text-sm"><thead><tr className={headRow}><th scope="col" className="rounded-l-xl pl-4">Name</th><th scope="col">Sent</th><th scope="col">Won</th><th scope="col">Lost</th><th scope="col">Close rate</th><th scope="col" className="rounded-r-xl pr-4 text-right!">Won value</th></tr></thead><tbody>{d.people.map((r, i) => <tr key={r.userId} style={nth(i)} className={bodyRow}><td className="max-w-60 truncate pl-4 pr-3 font-medium">{r.name}</td><td>{r.sent}</td><td>{r.won}</td><td>{r.lost}</td><td>{rate(r.closeRate)}</td><td className="pr-4 text-right tabular-nums">{money(r.wonValue, currency)}</td></tr>)}</tbody></table></div></section>}
      </>}</>}</>}</PageFrame>;
}
