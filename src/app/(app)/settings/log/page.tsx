'use client';
import type { AdminEventDto } from '@/shared';
import { useDeferredValue, useState } from 'react';
import useSWRInfinite from 'swr/infinite';
import { bodyRow, Empty, headRow, LoadError, Loading, nth, useCan } from '@/components/app/parts';
import { SettingsFrame } from '@/components/app/settings';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';

interface Page { items: AdminEventDto[]; more: boolean }
export default function LogPage() {
  const may = useCan('team'), [text, setText] = useState(''), q = useDeferredValue(text.trim());
  const { data, error, size, setSize, isValidating, mutate } = useSWRInfinite<Page>((i, last: Page | null) => (!may || (last && !last.more) ? null : `/admin/log?${new URLSearchParams({ ...(q ? { q } : {}), ...(last ? { before: last.items.at(-1)!.id } : {}) })}`), api, { keepPreviousData: true });
  const items = data?.flatMap((p) => p.items) ?? [];
  return <SettingsFrame>{!may ? <Empty title="Only the owner and admins can open this" text="It shows changes to the team and its settings." /> : error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading /> : <>
    <div className="flex flex-wrap items-center justify-between gap-4"><p className="max-w-xl text-sm text-muted-foreground">Every change to the team, its access and its settings. Nobody can edit this list.</p><Input type="search" aria-label="Search the history" placeholder="Search by person or detail" value={text} onChange={(e) => setText(e.target.value)} className="max-w-xs" /></div>
    {!items.length ? <p className="rounded-card bg-tile p-10 text-center text-sm text-muted-foreground">Nothing here yet.</p> : <table className="w-full table-fixed border-separate border-spacing-0 text-sm"><thead><tr className={headRow}><th scope="col" className="rounded-l-xl pl-4 max-md:rounded-r-xl">What</th><th scope="col" className="hidden w-[30%] md:table-cell">Who</th><th scope="col" className="hidden w-48 rounded-r-xl md:table-cell">When</th></tr></thead><tbody>{items.map((e, i) => <tr key={e.id} className={bodyRow} style={nth(i % 50)}><td className="py-3 pl-4 pr-3"><span className="block font-medium">{e.text}</span><span className="block break-words text-xs text-muted-foreground">{e.detail}</span><span className="block break-words text-xs text-muted-foreground md:hidden">{e.actor}, {dateTime(e.createdAt)}</span></td><td className="hidden pr-3 md:table-cell"><span className="block truncate" title={e.actor}>{e.actor}</span><span className="text-xs text-muted-foreground">{e.ip}</span></td><td className="hidden text-muted-foreground md:table-cell">{dateTime(e.createdAt)}</td></tr>)}</tbody></table>}
    {data.at(-1)?.more && <Button variant="outline" disabled={isValidating} onClick={() => void setSize(size + 1)}>Show older</Button>}</>}</SettingsFrame>;
}
