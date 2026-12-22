'use client';
import { contactBody, type ContactDto, type GroupDto, groupBody } from '@/shared';
import { PencilSimpleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useDeferredValue, useState } from 'react';
import useSWR, { mutate as refresh } from 'swr';
import { bodyRow, Confirm, Empty, headRow, LoadError, Loading, nth, Pager, Tabs, Upgrade, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, json } from '@/lib/api';
import { plural } from '@/lib/format';
import { useGroups } from '@/lib/hooks';

const reload = () => refresh((k) => typeof k === 'string' && (k.startsWith('/contacts') || k === '/groups'));
export default function ContactsPage() {
  const [tab, setTab] = useState<'people' | 'groups'>('people'), [adding, setAdding] = useState(false), groups = useFeature('routing');
  return (
    <PageFrame title="Contacts" action={(tab === 'people' || groups) && <Button onClick={() => setAdding(true)}>{tab === 'people' ? 'Add contact' : 'New group'}</Button>}>
      <Tabs label="Contacts or groups" value={tab} onChange={setTab} items={[{ key: 'people', label: 'People' }, { key: 'groups', label: 'Signing groups' }] as const} />
      {tab === 'people' ? <People adding={adding} close={() => setAdding(false)} add={() => setAdding(true)} /> : <><Groups adding={adding} close={() => setAdding(false)} add={() => setAdding(true)} may={groups} />{!groups && <Upgrade feature="routing" />}</>}
    </PageFrame>
  );
}
interface Shared { adding: boolean; close: () => void; add: () => void }
const icon = 'rounded-lg p-2.5 text-menu hover:bg-well';
function People({ adding, close, add }: Shared) {
  const [text, setText] = useState(''), q = useDeferredValue(text.trim()), [page, setPage] = useState(1);
  const [editing, setEditing] = useState<ContactDto | null>(null), [removing, setRemoving] = useState<ContactDto | null>(null);
  const { data, error, mutate } = useSWR<{ items: ContactDto[]; total: number }>(`/contacts?${new URLSearchParams({ page: String(page), pageSize: '20', ...(q ? { q } : {}) })}`, api, { keepPreviousData: true });
  const done = async () => { await reload(); setEditing(null); close(); };
  return <>
    {(q || !!data?.total) && <Input type="search" aria-label="Search contacts" placeholder="Search by name, email or company" value={text} onChange={(e) => { setText(e.target.value); setPage(1); }} className="max-w-sm" />}
    {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading /> : !data.items.length ? (q ? <p className="text-sm text-muted-foreground">No contact matches “{q}”.</p> : <Empty title="No contacts yet" text="Everyone you send to is added here, so you can pick them next time."><Button onClick={add}>Add contact</Button></Empty>)
      : <table className="w-full table-fixed border-separate border-spacing-0 text-sm"><thead><tr className={headRow}><th scope="col" className="rounded-l-xl pl-4">Name</th><th scope="col" className="hidden sm:table-cell">Email</th><th scope="col" className="hidden lg:table-cell">Company</th><th scope="col" className="w-28 rounded-r-xl">Action</th></tr></thead><tbody>{data.items.map((c, i) => <tr key={c.id} style={nth(i)} className={bodyRow}><td className="pl-4 pr-3"><span className="block truncate font-medium">{c.name}</span><span className="block truncate text-xs text-muted-foreground sm:hidden">{c.email}</span></td><td className="hidden truncate pr-3 sm:table-cell">{c.email}</td><td className="hidden truncate pr-3 text-muted-foreground lg:table-cell">{c.company}</td><td><button className={icon} aria-label={`Change ${c.name}`} onClick={() => setEditing(c)}><PencilSimpleIcon size={17} /></button><button className={icon} aria-label={`Delete ${c.name}`} onClick={() => setRemoving(c)}><TrashIcon size={17} /></button></td></tr>)}</tbody></table>}
    {data && <Pager page={page} total={data.total} size={20} onPage={setPage} />}
    <Dialog open={adding || !!editing} onOpenChange={(o) => { if (!o) { setEditing(null); close(); } }}><DialogContent aria-describedby={undefined}><DialogTitle>{editing ? 'Change contact' : 'Add contact'}</DialogTitle><ContactForm contact={editing} done={done} /></DialogContent></Dialog>
    <Confirm open={!!removing} onClose={() => setRemoving(null)} title={`Delete ${removing?.name}?`} text="They are removed from your contacts. Documents you sent them stay." yes="Delete contact" act={async () => { await api(`/contacts/${removing!.id}`, json({}, 'DELETE')); await reload(); }} />
  </>;
}
function ContactForm({ contact, done }: { contact: ContactDto | null; done: () => Promise<void> }) {
  const f = useZodForm(contactBody, async (body) => { await (contact ? api(`/contacts/${contact.id}`, json(body, 'PATCH')) : api('/contacts', json(body))); await done(); });
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Name" name="name" defaultValue={contact?.name} autoFocus error={f.errors.name} /><FormField label="Email" name="email" type="email" defaultValue={contact?.email} error={f.errors.email} /><FormField label="Company (optional)" name="company" defaultValue={contact?.company} error={f.errors.company} /><SubmitButton busy={f.busy}>Save contact</SubmitButton></form>;
}
function Groups({ adding, close, add, may }: Shared & { may: boolean }) {
  const { data, error, mutate } = useGroups(true), [editing, setEditing] = useState<GroupDto | null>(null), [removing, setRemoving] = useState<GroupDto | null>(null);
  const done = async () => { await reload(); setEditing(null); close(); };
  return <>
    {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading rows={2} /> : !data.items.length ? may && <Empty title="Let any one of several people sign" text="Send to a group, such as Finance. The first person to finish signs for all of them."><Button onClick={add}>New group</Button></Empty>
      : <ul className="grid gap-4 md:grid-cols-2">{data.items.map((g, i) => <li key={g.id} style={nth(i)} className="stagger flex animate-enter items-start justify-between gap-3 rounded-card border bg-tile p-5"><div className="min-w-0"><h2 className="truncate text-lg">{g.name}</h2><p className="text-sm text-muted-foreground">{plural(g.members.length, 'person', 'people')}</p><p className="mt-2 break-words text-sm">{g.members.map((m) => m.name).join(', ')}</p></div><div className="flex shrink-0">{may && <button className={icon} aria-label={`Change ${g.name}`} onClick={() => setEditing(g)}><PencilSimpleIcon size={17} /></button>}<button className={icon} aria-label={`Delete ${g.name}`} onClick={() => setRemoving(g)}><TrashIcon size={17} /></button></div></li>)}</ul>}
    <Dialog open={adding || !!editing} onOpenChange={(o) => { if (!o) { setEditing(null); close(); } }}><DialogContent><DialogTitle>{editing ? 'Change group' : 'New group'}</DialogTitle><DialogDescription>Everyone gets the email. The first one to finish counts.</DialogDescription><GroupForm group={editing} done={done} /></DialogContent></Dialog>
    <Confirm open={!!removing} onClose={() => setRemoving(null)} title={`Delete ${removing?.name}?`} text="You can no longer send to this group. Envelopes already sent stay as they are." yes="Delete group" act={async () => { await api(`/groups/${removing!.id}`, json({}, 'DELETE')); await reload(); }} />
  </>;
}
function GroupForm({ group, done }: { group: GroupDto | null; done: () => Promise<void> }) {
  const [members, setMembers] = useState(() => (group?.members ?? [{ name: '', email: '' }, { name: '', email: '' }]).map((m) => ({ ...m, key: crypto.randomUUID() })));
  const used = members.filter((m) => m.name.trim() || m.email.trim());
  const f = useZodForm(groupBody, async (body) => { await (group ? api(`/groups/${group.id}`, json(body, 'PATCH')) : api('/groups', json(body))); await done(); }, () => ({ members: used.map(({ name, email }) => ({ name, email })) }));
  const set = (key: string, v: object) => setMembers(members.map((m) => (m.key === key ? { ...m, ...v } : m)));
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message ?? f.errors.members}</FormProblem><FormField label="Group name" name="name" defaultValue={group?.name} autoFocus error={f.errors.name} />
    <ul className="max-h-72 space-y-3 overflow-y-auto p-1">{members.map((m, i) => { const at = used.indexOf(m), wrong = f.errors[`members.${at}.name`] ?? f.errors[`members.${at}.email`]; return <li key={m.key} className="space-y-1"><div className="flex gap-2"><Input aria-label={`Name of person ${i + 1}`} placeholder="Name" value={m.name} onChange={(e) => set(m.key, { name: e.target.value })} /><Input type="email" aria-label={`Email of person ${i + 1}`} placeholder="Email" value={m.email} onChange={(e) => set(m.key, { email: e.target.value })} /><button type="button" className={icon} disabled={members.length === 1} aria-label={`Remove person ${i + 1}`} onClick={() => setMembers(members.filter((x) => x !== m))}><TrashIcon size={17} /></button></div>{wrong && <p className="text-sm text-destructive">{wrong}</p>}</li>; })}</ul>
    {members.length < 20 && <Button type="button" variant="outline" size="sm" onClick={() => setMembers([...members, { name: '', email: '', key: crypto.randomUUID() }])}><PlusIcon />Add a person</Button>}<SubmitButton busy={f.busy}>Save group</SubmitButton></form>;
}
