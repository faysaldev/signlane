'use client';
import { type CloudFileDto, type IntegrationDto, type Store, STORES } from '@/shared';
import { CloudArrowDownIcon, FileTextIcon } from '@phosphor-icons/react';
import { useRouter } from 'next/navigation';
import { useDeferredValue, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, errorMessage, json } from '@/lib/api';
import { shortDate } from '@/lib/format';
import { refreshDocuments } from '@/lib/hooks';
import { LoadError, Loading, Tabs, useCan, useFeature } from './parts';

/** Files from the connected Google Drive, Dropbox or OneDrive. Only for those who manage the connection, because it opens that whole account. */
export function CloudImport() {
  const may = useCan('team'), on = useFeature('api'), { data } = useSWR<{ items: IntegrationDto[] }>(may && on ? '/integrations' : null, api, { revalidateOnFocus: false });
  const stores = (Object.keys(STORES) as Store[]).filter((x) => data?.items.some((y) => y.provider === x && y.account !== null)), [open, setOpen] = useState(false);
  if (!may || !on || !stores.length) return null;
  return <><Button variant="outline" onClick={() => setOpen(true)}><CloudArrowDownIcon /><span className="max-sm:sr-only">From {stores.length === 1 ? STORES[stores[0]!] : 'the cloud'}</span></Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl"><DialogTitle>Choose a file</DialogTitle><DialogDescription>We copy it here. The file in your cloud stays as it is.</DialogDescription>{open && <Browse stores={stores} />}</DialogContent></Dialog></>;
}
function Browse({ stores }: { stores: Store[] }) {
  const router = useRouter(), [store, setStore] = useState(stores[0]!), [text, setText] = useState(''), q = useDeferredValue(text.trim()), [busy, setBusy] = useState('');
  const { data, error, mutate } = useSWR<{ items: CloudFileDto[] }>(`/integrations/${store}/files?${new URLSearchParams(q ? { q } : {})}`, api, { keepPreviousData: false, revalidateOnFocus: false, dedupingInterval: 10_000 });
  const take = async (f: CloudFileDto) => { setBusy(f.id); try { const { id } = await api<{ id: string }>(`/integrations/${store}/import`, json({ fileId: f.id })); void refreshDocuments(); router.push(`/documents/${id}`); } catch (e) { toast.error(errorMessage(e)); setBusy(''); } };
  return <div className="min-w-0 space-y-4">{stores.length > 1 && <Tabs label="Where" value={store} onChange={setStore} items={stores.map((k) => ({ key: k, label: STORES[k] }))} />}<Input type="search" aria-label="Search files" placeholder="Search by name" value={text} onChange={(e) => setText(e.target.value)} />
    {error ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading rows={3} /> : !data.items.length ? <p className="rounded-xl bg-tile p-8 text-center text-sm text-muted-foreground">No files found.</p> : <ul className="space-y-1">{data.items.map((f) => <li key={f.id}><button disabled={!!busy} onClick={() => void take(f)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors duration-200 hover:bg-segment disabled:opacity-60"><FileTextIcon size={18} className="shrink-0" /><span className="min-w-0 flex-1 truncate">{f.name}</span><span className="shrink-0 text-xs text-muted-foreground">{busy === f.id ? 'Copying' : f.modifiedAt && shortDate(f.modifiedAt)}</span></button></li>)}</ul>}</div>;
}
