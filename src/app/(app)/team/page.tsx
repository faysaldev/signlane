'use client';
import { canManage, inviteBody, type MemberDto, type Role, ROLES, type TeamDto, transferBody, workspaceBody } from '@/shared';
import { CheckIcon, DotsThreeIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR, { mutate as refresh } from 'swr';
import { bodyRow, box, Confirm, headRow, LoadError, Loading, nth, SelectField, Upgrade, useCan, useFeature } from '@/components/app/parts';
import { Avatar, PageFrame } from '@/components/app/shell';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, errorMessage, json } from '@/lib/api';
import { plural, shortDate } from '@/lib/format';
import { useMe } from '@/lib/hooks';

const GIVEN: Exclude<Role, 'OWNER'>[] = ['ADMIN', 'MEMBER', 'VIEWER'];
type Ask = { kind: 'invite' } | { kind: 'role' | 'remove'; who: MemberDto } | { kind: 'transfer' } | null;
export default function TeamPage() {
  const { data: me } = useMe(), { data: team, error, mutate } = useSWR<TeamDto>('/team', api), teams = useFeature('teams'), manage = useCan('team'), owner = useCan('transfer');
  const [ask, setAsk] = useState<Ask>(null), [leaving, setLeaving] = useState(false);
  const save = async (t: TeamDto) => { await mutate(t, { revalidate: false }); setAsk(null); };
  const role = me?.workspace.role ?? 'VIEWER', used = team ? team.members.length + team.invites.length : 0;
  return (
    <PageFrame title="Team" action={manage && teams && <Button onClick={() => setAsk({ kind: 'invite' })}>Invite someone</Button>}>
      {!teams && manage && <Upgrade feature="teams" />}
      {error && !team ? <LoadError error={error} retry={() => void mutate()} /> : !team || !me ? <Loading /> : <>
        {manage && <TeamName team={team} save={async (t) => { await save(t); void refresh('/me'); toast('Name saved.'); }} />}
        <section className="space-y-4"><div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-2xl">Members</h2><p className="text-sm text-muted-foreground">{team.seats ? `${used} of ${plural(team.seats, 'seat')} used` : plural(used, 'person', 'people')}</p></div>
          <table className="w-full table-fixed border-separate border-spacing-0 text-sm"><thead><tr className={headRow}><th scope="col" className="rounded-l-xl pl-4">Name</th><th scope="col" className="w-24 sm:w-32">Role</th><th scope="col" className="hidden w-32 md:table-cell">Joined</th><th scope="col" className="w-16 rounded-r-xl sm:w-20">Action</th></tr></thead>
            <tbody>{team.members.map((m, i) => <tr key={m.userId} style={nth(i)} className={bodyRow}><td className="pl-4 pr-3"><span className="flex items-center gap-3"><Avatar name={m.name} className="max-sm:hidden" /><span className="min-w-0"><span className="block truncate font-medium">{m.name}{m.userId === me.id && ' (you)'}</span><span className="block truncate text-xs text-muted-foreground">{m.email}</span>{m.paused && <span className="block text-xs text-destructive">Read only until there is a free seat</span>}</span></span></td><td>{ROLES[m.role].name}</td><td className="hidden text-muted-foreground md:table-cell">{shortDate(m.joinedAt)}</td>
              <td>{manage && canManage(role, m.role) && m.userId !== me.id && <DropdownMenu><DropdownMenuTrigger aria-label={`Actions for ${m.name}`} className="rounded-lg p-2.5 hover:bg-well"><DotsThreeIcon size={18} weight="bold" /></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => setAsk({ kind: 'role', who: m })}>Change role</DropdownMenuItem><DropdownMenuItem variant="destructive" onSelect={() => setAsk({ kind: 'remove', who: m })}>Remove from team</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}</td></tr>)}</tbody></table></section>
        {team.invites.length > 0 && <section className="space-y-4"><h2 className="text-2xl">Invited</h2><ul className="space-y-2">{team.invites.map((v) => <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-tile px-4 py-3 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{v.email}</span><span className="text-xs text-muted-foreground">{ROLES[v.role].name} · Link works until {shortDate(v.expiresAt)}</span></span>{canManage(role, v.role) && <span className="flex gap-2"><Button size="sm" variant="outline" aria-label={`Send again to ${v.email}`} onClick={async () => { try { await save(await api('/team/invites', json({ email: v.email, role: v.role }))); toast(`Invitation sent to ${v.email} again.`); } catch (e) { toast.error(errorMessage(e)); } }}>Send again</Button><Button size="sm" variant="ghost" aria-label={`Withdraw the invitation to ${v.email}`} onClick={async () => { try { await save(await api(`/team/invites/${v.id}`, json({}, 'DELETE'))); } catch (e) { toast.error(errorMessage(e)); } }}>Withdraw</Button></span>}</li>)}</ul></section>}
        <RoleTable />
        {(owner ? team.members.length > 1 : me.workspaces.length > 1) && <section className={box}>{owner ? <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-xl">Hand over the team</h2><p className="mt-1 text-sm text-muted-foreground">Someone else becomes the owner, and you become an admin.</p></div><Button variant="outline" onClick={() => setAsk({ kind: 'transfer' })}>Hand over</Button></div>
          : <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-xl">Leave this team</h2><p className="mt-1 text-sm text-muted-foreground">Your documents here go to the owner.</p></div><Button variant="outline" onClick={() => setLeaving(true)}>Leave team</Button></div>}</section>}
        <Dialog open={!!ask} onOpenChange={(o) => !o && setAsk(null)}><DialogContent>
          {ask?.kind === 'invite' && <><DialogTitle>Invite someone</DialogTitle><DialogDescription>We email them a link that works for 7 days.</DialogDescription><Invite role={role} done={async (t, to) => { await save(t); toast(`Invitation sent to ${to}.`); }} /></>}
          {ask?.kind === 'role' && <><DialogTitle>Change role of {ask.who.name}</DialogTitle><DialogDescription>It takes effect right away.</DialogDescription><ChangeRole who={ask.who} mine={role} done={async (t) => { await save(t); toast('Role changed.'); }} /></>}
          {ask?.kind === 'remove' && <><DialogTitle>Remove {ask.who.name}?</DialogTitle><DialogDescription>They lose access now. Choose who takes over their documents and templates.</DialogDescription><Remove who={ask.who} members={team.members} me={me.id} done={async (t) => { await save(t); toast(`${ask.who.name} was removed.`); }} /></>}
          {ask?.kind === 'transfer' && <><DialogTitle>Hand over the team</DialogTitle><DialogDescription>Only the new owner can give it back to you.</DialogDescription><Transfer members={team.members.filter((m) => m.userId !== me.id)} done={() => window.location.reload()} /></>}
        </DialogContent></Dialog>
        <Confirm open={leaving} onClose={() => setLeaving(false)} title={`Leave ${team.name}?`} text="Your documents in this team go to the owner, and you lose access to it." yes="Leave team" no="Stay" act={async () => { await api('/team/leave', json()); window.location.assign('/dashboard'); }} /></>}
    </PageFrame>
  );
}
function TeamName({ team, save }: { team: TeamDto; save: (t: TeamDto) => Promise<void> }) {
  const f = useZodForm(workspaceBody, async (body) => save(await api('/team', json(body, 'PATCH'))));
  return <section className={box}><form onSubmit={f.onSubmit} noValidate className="flex flex-wrap items-end gap-3"><div className="w-full sm:w-80"><FormField label="Team name" name="name" defaultValue={team.name} maxLength={80} error={f.errors.name ?? f.problem?.message} /></div><Button type="submit" variant="outline" className="h-11" disabled={f.busy}>Save name</Button></form></section>;
}
const RolePick = ({ mine, value, onChange }: { mine: Role; value: string; onChange: (r: string) => void }) => <SelectField label="Role" value={value} onChange={(e) => onChange(e.target.value)} hint={ROLES[value as Role].about}>{GIVEN.filter((r) => canManage(mine, r)).map((r) => <option key={r} value={r}>{ROLES[r].name}</option>)}</SelectField>;
function Invite({ role, done }: { role: Role; done: (t: TeamDto, to: string) => Promise<void> }) {
  const [as, setAs] = useState('MEMBER'), f = useZodForm(inviteBody, async (body) => done(await api('/team/invites', json(body)), body.email), () => ({ role: as }));
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Email" name="email" type="email" autoFocus error={f.errors.email} /><RolePick mine={role} value={as} onChange={setAs} /><SubmitButton busy={f.busy}>Send invitation</SubmitButton></form>;
}
function ChangeRole({ who, mine, done }: { who: MemberDto; mine: Role; done: (t: TeamDto) => Promise<void> }) {
  const [as, setAs] = useState<string>(who.role), [busy, setBusy] = useState(false);
  return <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await done(await api(`/team/members/${who.userId}`, json({ role: as }, 'PATCH'))); } catch (x) { toast.error(errorMessage(x)); setBusy(false); } }}><RolePick mine={mine} value={as} onChange={setAs} /><SubmitButton busy={busy}>Save role</SubmitButton></form>;
}
function Remove({ who, members, me, done }: { who: MemberDto; members: MemberDto[]; me: string; done: (t: TeamDto) => Promise<void> }) {
  const [to, setTo] = useState(me), [busy, setBusy] = useState(false);
  return <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await done(await api(`/team/members/${who.userId}/remove`, json({ transferTo: to }))); } catch (x) { toast.error(errorMessage(x)); setBusy(false); } }}><SelectField label="Give their documents to" value={to} onChange={(e) => setTo(e.target.value)}>{members.filter((m) => m.userId !== who.userId && m.role !== 'VIEWER').map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}</SelectField><Button type="submit" variant="destructive" size="lg" className="w-full" disabled={busy}>{busy ? 'One moment' : 'Remove from team'}</Button></form>;
}
function Transfer({ members, done }: { members: MemberDto[]; done: () => void }) {
  const [to, setTo] = useState(members[0]!.userId), f = useZodForm(transferBody, async (body) => { await api('/team/transfer', json(body)); done(); }, () => ({ userId: to }));
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><SelectField label="New owner" value={to} onChange={(e) => setTo(e.target.value)}>{members.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}</SelectField><FormField label="Your password" name="password" type="password" autoComplete="current-password" error={f.errors.password} /><SubmitButton busy={f.busy} variant="dark">Hand over the team</SubmitButton></form>;
}
const CAN: [string, Role[]][] = [['Read shared documents', ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER']], ['Send documents and make templates', ['OWNER', 'ADMIN', 'MEMBER']], ['See everyone’s documents', ['OWNER', 'ADMIN']], ['Manage people, brand and reports', ['OWNER', 'ADMIN']], ['Manage admins and billing', ['OWNER']]];
const RoleTable = () => <details className="group rounded-card border bg-tile px-6"><summary className="cursor-pointer rounded-lg py-5 text-lg font-medium">What each role can do</summary><div className="overflow-x-auto pb-5"><table className="w-full min-w-120 text-sm"><thead><tr className="text-left"><td />{(Object.keys(ROLES) as Role[]).map((r) => <th key={r} scope="col" className="p-2 font-medium">{ROLES[r].name}</th>)}</tr></thead><tbody>{CAN.map(([t, roles]) => <tr key={t}><th scope="row" className="py-2 pr-3 text-left font-normal">{t}</th>{(Object.keys(ROLES) as Role[]).map((r) => <td key={r} className="p-2">{roles.includes(r) ? <CheckIcon weight="bold" aria-label="Yes" /> : <span className="text-muted-foreground">No</span>}</td>)}</tr>)}</tbody></table></div></details>;
