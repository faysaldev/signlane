'use client';
import { type DocumentDetailDto, type EnvelopeDetailDto, MAX_ENVELOPE_DOCUMENTS, MAX_RECIPIENTS, mustAct, recipientRole, type RecipientRole } from '@/shared';
import { CaretDownIcon, FileArrowUpIcon, FolderOpenIcon, PlusIcon, TrashIcon, UserPlusIcon, UsersThreeIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { PdfBadge } from '@/components/app/doc-table';
import { SelectField, selectClass, Switch, useFeature } from '@/components/app/parts';
import { useUpload, useUploadTarget } from '@/components/app/upload';
import { pendingSaves } from '@/components/editor/use-fields';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { api, errorMessage, json } from '@/lib/api';
import { pages, plural } from '@/lib/format';
import { refreshDocuments, useContacts, useDocuments, useGroups, useMe } from '@/lib/hooks';
import { PersonAvatar, ROLE } from './people';
import { PersonMore } from './person-more';
import { type DraftPerson, type DraftState, newPerson } from './use-draft';

/** Removes gaps, so the steps always read 1, 2, 3. */
const tidy = (people: DraftPerson[]) => { const steps = [...new Set(people.map((p) => p.step))].sort((a, b) => a - b); return people.map((p) => ({ ...p, step: steps.indexOf(p.step) + 1 })); };
const special = (p: DraftPerson) => p.inPerson || p.emailCode || !!p.delayHours || !!p.condition || p.hiddenDocumentIds.length > 0 || p.language !== 'en' || p.delivery !== 'EMAIL' || p.smsCode || p.idCheck || p.witness;

export function PeopleStep({ env, d, strict, onChange }: { env: EnvelopeDetailDto; d: DraftState; strict: boolean; onChange: (e: EnvelopeDetailDto) => void }) {
  const { data: me } = useMe(), template = env.status === 'TEMPLATE';
  const { pick } = useUpload();
  const files = useDocuments({ status: 'DRAFT', pageSize: 50 }).data?.items.filter((x) => !x.envelope) ?? [];
  const contacts = useContacts(true).data?.items ?? [], groups = useGroups(true).data?.items ?? [];
  const inPerson = useFeature('inPerson'), routing = useFeature('routing');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const { people } = d.draft, ordered = people.some((p) => p.step > 1);
  const change = (key: string, patch: Partial<DraftPerson>) => d.set({ people: people.map((p) => (p.key === key ? { ...p, ...patch } : p)) });
  const empty = (p: DraftPerson) => !p.name.trim() && !p.email.trim() && !p.groupId && (!p.roleName.trim() || (template && p.roleName === 'Signer'));
  const idOf = (p: DraftPerson) => p.id ?? d.idOf(p.key);
  const fieldsOf = (p: DraftPerson) => { const id = idOf(p); return id ? env.documents.reduce((n, x) => n + (x.fieldCounts[id] ?? 0), 0) : 0; };
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const remove = (p: DraftPerson) => d.set({ people: tidy(people.filter((x) => x.key !== p.key)) });
  const setRole = (p: DraftPerson, role: RecipientRole) => change(p.key, { role, ...(role === 'SIGNER' ? {} : { witness: false }), ...(mustAct(role) ? {} : { inPerson: false, emailCode: false, smsCode: false }) });
  /** Nobody loses fields without being asked what should happen to them. */
  const leave = (person: DraftPerson, role: RecipientRole | null) => {
    const count = fieldsOf(person);
    if (count) return setLeaving({ person, role, count });
    if (role) setRole(person, role); else remove(person);
  };
  const add = (more?: Partial<DraftPerson>) => {
    const next = newPerson(ordered ? Math.max(...people.map((p) => p.step)) + 1 : 1, { ...(template ? { roleName: `Person ${people.length + 1}` } : {}), ...more }), spare = people.find(empty);
    d.set({ people: more && spare ? people.map((p) => (p === spare ? { ...p, ...more } : p)) : [...people, next] });
    if (!more) requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`${template ? 'roleName' : 'name'}-${next.key}`)?.focus()));
  };
  const attach = useCallback(async (doc: { id: string; name: string }) => {
    try { onChange(await api<EnvelopeDetailDto>(`/envelopes/${env.id}/documents`, json({ documentId: doc.id }))); void refreshDocuments(); } catch (e) { toast.error(errorMessage(e)); }
  }, [env.id, onChange]);
  useUploadTarget(attach as (d: DocumentDetailDto) => Promise<void>);
  /** Choosing a known name also fills in the email address. */
  function type(p: DraftPerson, f: 'name' | 'email' | 'roleName', value: string) {
    const hits = f === 'name' ? contacts.filter((c) => c.name === value) : f === 'email' ? contacts.filter((c) => c.email === value) : [];
    change(p.key, { [f]: value, ...(hits.length === 1 && f === 'name' && !p.email.trim() ? { email: hits[0]!.email } : {}), ...(hits.length === 1 && f === 'email' && !p.name.trim() ? { name: hits[0]!.name } : {}) });
  }
  const label = (p: DraftPerson) => (p.groupId ? groups.find((g) => g.id === p.groupId)?.name : p.name.trim() || p.roleName.trim() || p.email.trim()) || 'This person';
  return (
    <div className="space-y-10">
      <Dialog open={!!leaving} onOpenChange={(o) => !o && setLeaving(null)}><DialogContent><DialogTitle>{leaving && (leaving.role ? `${label(leaving.person)} will not sign any more` : `Remove ${label(leaving.person)}?`)}</DialogTitle><DialogDescription>{leaving && `${label(leaving.person)} has ${plural(leaving.count, 'field')} in this ${template ? 'template' : 'agreement'}.`}</DialogDescription>
        {leaving && <LeavingForm env={env} d={d} who={leaving} close={() => setLeaving(null)} onChange={onChange} done={() => (leaving.role ? setRole(leaving.person, leaving.role) : remove(leaving.person))} others={people.filter((x) => x.key !== leaving.person.key && x.role === 'SIGNER' && idOf(x)).map((x) => ({ id: idOf(x)!, name: label(x) }))} />}</DialogContent></Dialog>
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl">Documents</h2>
          {env.documents.length < MAX_ENVELOPE_DOCUMENTS && <div className="flex gap-2">
            {files.length > 0 && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="sm"><FolderOpenIcon />From My files</Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="max-h-72 w-64">{files.map((f) => <DropdownMenuItem key={f.id} onSelect={() => void attach(f)}><span className="truncate">{f.name}</span></DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>}
            <Button variant="outline" size="sm" onClick={() => pick()}><FileArrowUpIcon />Add a file</Button>
          </div>}
        </div>
        <ol className="space-y-2">{env.documents.map((x) => (
          <li key={x.id} className="flex animate-enter items-center gap-4 rounded-2xl border bg-tile px-4 py-3"><PdfBadge /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{x.name}</p><p className="text-xs text-muted-foreground">{pages(x.pageCount)}</p><MustAccept env={env} doc={x} onChange={onChange} /></div>
            {env.documents.length > 1 && <button aria-label={`Remove ${x.name}`} className="rounded-lg p-2 text-menu hover:bg-well" onClick={async () => { try { onChange(await api(`/envelopes/${env.id}/documents/${x.id}`, json({}, 'DELETE'))); toast(`${x.name} is back in My files.`); void refreshDocuments(); } catch (e) { toast.error(errorMessage(e)); } }}><TrashIcon size={17} /></button>}</li>
        ))}</ol>
      </section>
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl">{template ? 'Roles' : 'People'}</h2>
          <Switch checked={ordered} disabled={people.length < 2} onChange={(e) => d.set({ people: people.map((p, i) => ({ ...p, step: e.target.checked ? i + 1 : 1 })) })}>In a set order</Switch>
        </div>
        {template && <p className="text-sm text-muted-foreground">Name each role, such as Client. Leave the name and email empty if they change every time.</p>}
        {ordered && <p className="text-sm text-muted-foreground">People with the same number can act at the same time. The next number is emailed when they are all done.</p>}
        <datalist id="contact-names">{contacts.map((c) => <option key={c.id} value={c.name}>{c.email}</option>)}</datalist><datalist id="contact-emails">{contacts.map((c) => <option key={c.id} value={c.email}>{c.name}</option>)}</datalist>
        <ul className="space-y-3">{people.map((p, i) => {
          const show = (f: string) => { const m = d.errors[`${p.key}.${f}`] ?? (strict ? d.gaps[`${p.key}.${f}`] : undefined); return m && (strict || m.includes('already')) ? m : undefined; };
          const field = (f: 'name' | 'email' | 'roleName', label: string, placeholder = label) => <div className="min-w-0"><Input id={`${f}-${p.key}`} type={f === 'email' ? 'email' : 'text'} list={f === 'name' ? 'contact-names' : f === 'email' ? 'contact-emails' : undefined} aria-label={`${label} of person ${i + 1}`} placeholder={placeholder} autoComplete="off" value={p[f]} aria-invalid={!!show(f)} aria-describedby={show(f) ? `${f}-${p.key}-note` : undefined} onChange={(e) => type(p, f, e.target.value)} className="bg-panel" />{show(f) && <p id={`${f}-${p.key}-note`} className="mt-1 text-sm text-destructive">{show(f)}</p>}</div>;
          const group = p.groupId ? groups.find((g) => g.id === p.groupId) : null, more = open[p.key] ?? special(p);
          return (
            <li key={p.key} className="animate-enter space-y-4 rounded-card border bg-tile p-4">
              <div className="flex items-start gap-3">
                <PersonAvatar name={p.groupId ? (group?.name ?? '') : p.name || p.roleName} position={i} className="mt-1" />
                <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                  {template && <div className="sm:col-span-2">{field('roleName', 'Role name', 'Role name, for example Client')}</div>}
                  {!template && p.roleName && !p.groupId && <p className="text-sm text-muted-foreground sm:col-span-2">{p.roleName}</p>}
                  {p.groupId ? <div className="sm:col-span-2"><p className="flex min-h-11 items-center gap-2 text-sm font-medium"><UsersThreeIcon size={18} />{group?.name ?? 'This group was removed'}</p>{group && <p className="break-words text-xs text-muted-foreground">{group.members.map((m) => m.name).join(', ')}. The first of them to finish counts.</p>}</div>
                    : <>{field('name', 'Name', template ? 'Name (optional)' : 'Name')}{field('email', 'Email', template || p.inPerson ? 'Email (optional)' : 'Email')}</>}
                  <div><select aria-label={`Role of person ${i + 1}`} value={p.role} onChange={(e) => { const role = e.target.value as RecipientRole; if (role === 'SIGNER') setRole(p, role); else leave(p, role); }} className={selectClass}>{recipientRole.options.map((r) => <option key={r} value={r}>{ROLE[r].label}</option>)}</select><p className="mt-1 text-xs text-muted-foreground">{ROLE[p.role].hint}</p></div>
                  <div className="flex items-start gap-3">
                    {ordered && <select aria-label={`Step of person ${i + 1}`} value={p.step} onChange={(e) => change(p.key, { step: Number(e.target.value) })} className={cn(selectClass, 'w-24')}>{people.map((_, n) => <option key={n} value={n + 1}>Step {n + 1}</option>)}</select>}
                    <Button type="button" variant="ghost" className="h-11" aria-expanded={more} aria-label={`More options for person ${i + 1}`} onClick={() => setOpen({ ...open, [p.key]: !more })}>Options<CaretDownIcon className={cn('transition-transform duration-300 ease-enter', more && 'rotate-180')} /></Button>
                  </div>
                </div>
                <button aria-label={`Remove person ${i + 1}`} disabled={people.length === 1} onClick={() => leave(p, null)} className="mt-1 rounded-lg p-2 text-menu hover:bg-well disabled:opacity-35"><TrashIcon size={17} /></button>
              </div>
              {more && <PersonMore errors={d.errors} env={env} person={{ ...p, id: p.id ?? d.idOf(p.key) }} people={people.map((x) => ({ ...x, id: x.id ?? d.idOf(x.key) }))} n={i + 1} inPerson={inPerson} routing={routing} change={(v) => change(p.key, v)} />}
              {show('inPerson') && <p className="text-sm text-destructive">{show('inPerson')}</p>}
            </li>
          );
        })}</ul>
        <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={people.length >= MAX_RECIPIENTS} onClick={() => add()}><PlusIcon />{template ? 'Add a role' : 'Add a person'}</Button>
          {routing && groups.length > 0 && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" disabled={people.length >= MAX_RECIPIENTS}><UsersThreeIcon />Add a group</Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="max-h-72 w-64">{groups.map((g) => <DropdownMenuItem key={g.id} onSelect={() => add({ groupId: g.id, name: '', email: '', inPerson: false, roleName: template ? g.name : '' })}><span className="min-w-0 flex-1 truncate">{g.name}</span><span className="text-xs text-menu">{plural(g.members.length, 'person', 'people')}</span></DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>}
          {me && !template && !people.some((p) => p.email.trim().toLowerCase() === me.email) && <Button variant="ghost" onClick={() => add({ name: me.name, email: me.email })}><UserPlusIcon />Add myself</Button>}</div>
      </section>
    </div>
  );
}
interface Leaving { person: DraftPerson; /** Their new role, or nothing when they are removed. */ role: RecipientRole | null; count: number }
/** Asks where the fields of someone go who is removed, or who does not sign any more. */
function LeavingForm({ env, d, who, others, done, close, onChange }: { env: EnvelopeDetailDto; d: DraftState; who: Leaving; others: { id: string; name: string }[]; done: () => void; close: () => void; onChange: (e: EnvelopeDetailDto) => void }) {
  const [to, setTo] = useState(others[0]?.id ?? ''), [busy, setBusy] = useState(false), id = who.person.id ?? d.idOf(who.person.key);
  async function go() {
    setBusy(true);
    try {
      await d.flush();
      for (const x of env.documents.filter((x) => id && x.fieldCounts[id])) {
        await pendingSaves.get(x.id);
        const doc = await api<DocumentDetailDto>(`/documents/${x.id}`);
        const fields = to ? doc.fields.map((f) => (f.recipientId === id ? { ...f, recipientId: to } : f)) : doc.fields.filter((f) => f.recipientId !== id);
        await api(`/envelopes/${env.id}/documents/${x.id}/fields`, json({ revision: doc.revision, fields }, 'PUT'));
      }
      onChange(await api<EnvelopeDetailDto>(`/envelopes/${env.id}`));
      done(); close();
    } catch (e) { toast.error(errorMessage(e)); setBusy(false); }
  }
  return <div className="space-y-4">
    <SelectField label={who.count === 1 ? 'What should happen to it?' : 'What should happen to them?'} value={to} onChange={(e) => setTo(e.target.value)}>{others.map((o) => <option key={o.id} value={o.id}>Give {who.count === 1 ? 'it' : 'them'} to {o.name}</option>)}<option value="">Delete {who.count === 1 ? 'the field' : `the ${who.count} fields`}</option></SelectField>
    <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={close}>Go back</Button><Button variant={who.role ? 'default' : 'destructive'} disabled={busy} onClick={() => void go()}>{busy ? 'One moment' : who.role ? 'Change role' : 'Remove'}</Button></div>
  </div>;
}
function MustAccept({ env, doc, onChange }: { env: EnvelopeDetailDto; doc: EnvelopeDetailDto['documents'][number]; onChange: (e: EnvelopeDetailDto) => void }) {
  const [on, setOn] = useState(doc.mustAccept);
  async function set(mustAccept: boolean) {
    setOn(mustAccept);
    try { onChange(await api(`/envelopes/${env.id}/documents/${doc.id}`, json({ mustAccept }, 'PATCH'))); } catch (e) { setOn(!mustAccept); toast.error(errorMessage(e)); }
  }
  return <label className="mt-1.5 flex items-center gap-2 text-sm text-menu"><input type="checkbox" checked={on} aria-label={`Everyone has to read and accept ${doc.name}`} className="size-4 shrink-0 accent-[#5c8514]" onChange={(e) => void set(e.target.checked)} />Has to be read and accepted</label>;
}
