'use client';
import { BuildingsIcon, CodeIcon, LightningIcon, PlugsConnectedIcon, PlusIcon, AddressBookIcon, ArrowsLeftRightIcon, ChartLineUpIcon, ChatsTeardropIcon, HandshakeIcon, PresentationIcon, SealCheckIcon, TagIcon, CaretDoubleLeftIcon, CaretDownIcon, ChartBarIcon, CheckIcon, CreditCardIcon, DotsThreeVerticalIcon, FileTextIcon, GearSixIcon, type Icon, LinkSimpleIcon, ListIcon, MagnifyingGlassIcon, PaintBrushIcon, PaperPlaneTiltIcon, PencilSimpleLineIcon, PushPinIcon, SignOutIcon, SignatureIcon, SquaresFourIcon, StackIcon, UploadSimpleIcon, UsersIcon, UsersThreeIcon, XIcon } from '@phosphor-icons/react';
import { APP_NAME, type Feature, newWorkspaceBody, type Permission, PLAN_TITLES, ROLES, type UserDto } from '@/shared';
import { cn } from 'cn';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { mutate } from 'swr';
import { Logo, LogoMark } from '@/components/logo';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, ApiError, errorMessage, json } from '@/lib/api';
import { plural, setZone, shortDate } from '@/lib/format';
import { useInbox, useMe, useReviews } from '@/lib/hooks';
import { stopAlerts } from '@/lib/push';
import { SEEN } from '@/lib/theme';
import { LiveAlerts } from './alerts';
import { Bell } from './bell';
import { Help, HelpButton } from './help';
import { usePrefs, useTheme } from '@/lib/prefs';
import { SearchDialog } from './search';
import { useSettings } from './settings';
const TwoFactor = dynamic(() => import('./two-factor').then((m) => m.TwoFactor));

interface Item { href: string; label: string; icon: Icon; needs?: Permission; feature?: Feature }
const NAV: Item[] = [
  { href: '/dashboard', label: 'Overview', icon: SquaresFourIcon },
  { href: '/documents', label: 'My files', icon: FileTextIcon },
  { href: '/envelopes', label: 'Agreements', icon: PaperPlaneTiltIcon },
  { href: '/inbox', label: 'To sign', icon: PencilSimpleLineIcon },
  { href: '/templates', label: 'Templates', icon: StackIcon },
];
const MORE: Item[] = [
  { href: '/bulk', label: 'Bulk send', icon: UploadSimpleIcon, needs: 'send' },
  { href: '/forms', label: 'Public forms', icon: LinkSimpleIcon, needs: 'send' },
  { href: '/contacts', label: 'Contacts', icon: AddressBookIcon, needs: 'send' },
  { href: '/signatures', label: 'Signatures', icon: SignatureIcon },
];
const SELL: Item[] = [
  { href: '/proposals', label: 'Proposals', icon: PresentationIcon },
  { href: '/reviews', label: 'Reviews', icon: SealCheckIcon, needs: 'send', feature: 'proposals' },
  { href: '/rooms', label: 'Deal rooms', icon: ChatsTeardropIcon, feature: 'proposals' },
  { href: '/negotiations', label: 'Negotiations', icon: ArrowsLeftRightIcon, feature: 'proposals' },
  { href: '/contracts', label: 'Contracts', icon: HandshakeIcon, feature: 'proposals' },
  { href: '/catalogue', label: 'Catalogue', icon: TagIcon, needs: 'send', feature: 'proposals' },
  { href: '/sales', label: 'Sales', icon: ChartLineUpIcon, needs: 'send', feature: 'proposals' },
];
const MANAGE: Item[] = [
  { href: '/team', label: 'Team', icon: UsersIcon },
  { href: '/reports', label: 'Reports', icon: ChartBarIcon, needs: 'reports' },
  { href: '/automations', label: 'Automations', icon: LightningIcon, needs: 'team', feature: 'api' },
  { href: '/integrations', label: 'Connected apps', icon: PlugsConnectedIcon, needs: 'team', feature: 'api' },
  { href: '/developers', label: 'Developers', icon: CodeIcon, needs: 'team', feature: 'api' },
  { href: '/brand', label: 'Brand', icon: PaintBrushIcon, needs: 'brand' },
  { href: '/billing', label: 'Plan and billing', icon: CreditCardIcon, needs: 'billing' },
];
const SETTINGS: Item[] = [{ href: '/settings', label: 'Settings', icon: GearSixIcon }];
/** Folded until someone opens them, so the menu stays short. */
const GROUPS = [['More', MORE], ['Sales', SELL], ['Manage', MANAGE]] as const;
const at = (path: string, i: Item) => path === i.href || path.startsWith(`${i.href}/`);

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return <span aria-hidden className={cn('flex size-9 shrink-0 items-center justify-center rounded-full bg-[#3A4F4D] text-xs font-medium text-white', className)}>{initials}</span>;
}

export function AppShell({ children }: { children: ReactNode }) {
  useTheme();
  const { prefs, save } = usePrefs();
  const router = useRouter(), path = usePathname();
  const { data: me, error } = useMe();
  setZone(me?.prefs.timezone);
  const toSign = useInbox().data?.items.length ?? 0, sells = !!me?.workspace.plan.limits.proposals, toReview = useReviews(sells && me.workspace.can.includes('send')).data?.items.length ?? 0;
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState(false), [unfolded, setUnfolded] = useState<string[]>([]);
  const [search, setSearch] = useState(false), [opening, setOpening] = useState(false);
  const loggedOut = error instanceof ApiError && error.status === 401, here = !!me;
  useEffect(() => { try { if (here) localStorage.setItem(SEEN, '1'); else if (loggedOut) localStorage.removeItem(SEEN); } catch { /* storage can be switched off */ } }, [here, loggedOut]);

  useEffect(() => { setCollapsed(localStorage.getItem('sidebar') === 'small'); }, []);
  useEffect(() => { setMenu(false); }, [path]);
  // What someone opened stays open on this device, and so does the group of the current page.
  useEffect(() => {
    let kept: string[] = [];
    try { kept = (localStorage.getItem('menu-open') ?? '').split(','); } catch { /* storage can be switched off */ }
    setUnfolded((now) => [...new Set([...now, ...kept, ...GROUPS.filter(([, items]) => items.some((i) => at(path, i))).map(([name]) => name)])]);
  }, [path]);
  const fold = (name: string) => {
    const next = unfolded.includes(name) ? unfolded.filter((n) => n !== name) : [...unfolded, name];
    setUnfolded(next);
    try { localStorage.setItem('menu-open', next.filter(Boolean).join(',')); } catch { /* storage can be switched off */ }
  };
  useEffect(() => { if (loggedOut) router.replace(`/login?next=${encodeURIComponent(path)}`); }, [loggedOut, path, router]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  if (loggedOut) return null;

  // One open document, room or agreement brings its own bar, with its own help button.
  const small = collapsed && !menu, framed = !/^\/(proposals|documents|envelopes|negotiations|rooms)\/./.test(path);
  const allowed = (i: Item) => (!i.needs || !!me?.workspace.can.includes(i.needs)) && (!i.feature || !!me?.workspace.plan.limits[i.feature]);
  const waiting = (href: string) => (href === '/inbox' ? toSign : href === '/reviews' ? toReview : 0);
  const link = (item: Item) => {
    const { href, label, icon: I } = item, pinned = prefs.pins.includes(href), count = waiting(href), active = at(path, item);
    return (
      <div key={href} className="group/item relative shrink-0"><Link href={href} aria-current={active ? 'page' : undefined} title={small ? label : undefined}
        className={cn('flex h-10 items-center gap-3 shrink-0 rounded-xl px-3 text-sm transition-[background-color,box-shadow] duration-200', small ? 'justify-center px-0' : 'pr-9', 'scroll-mb-16', active ? 'bg-raised text-foreground shadow-soft' : 'text-menu hover:bg-well')}>
        <I size={18} /><span className={small ? 'sr-only' : 'flex-1'}>{label}</span>{count > 0 && !small && <span className="rounded-full bg-primary px-2 text-xs font-medium leading-5 text-primary-foreground">{count}<span className="sr-only"> waiting</span></span>}
      </Link>{!small && <button type="button" aria-label={pinned ? `Unpin ${label}` : `Pin ${label} to the top`} onClick={() => void save({ pins: pinned ? prefs.pins.filter((p) => p !== href) : [...prefs.pins, href].slice(-12) })} className={cn('absolute right-1.5 top-1.5 rounded-lg p-1.5 text-menu transition-opacity duration-200 hover:bg-segment focus-visible:opacity-100 group-hover/item:opacity-100 max-lg:opacity-100', pinned || active ? 'opacity-70' : 'opacity-0')}><PushPinIcon size={15} weight={pinned ? 'fill' : 'regular'} /></button>}</div>
    );
  };
  const every = [...NAV, ...MORE, ...SELL, ...MANAGE, ...SETTINGS].filter(allowed), pinned = prefs.pins.flatMap((p) => every.filter((i) => i.href === p)), rest = (i: Item) => allowed(i) && !prefs.pins.includes(i.href);
  return (
    <div className="flex h-dvh flex-col bg-frame lg:flex-row">
      <header className="flex items-center justify-between px-4 py-3 lg:hidden">
        <Link href="/dashboard" className="rounded-lg"><Logo /></Link>
        <div className="flex items-center gap-1">{framed && <HelpButton className="rounded-lg p-2 hover:bg-well sm:hidden" />}
        <button aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} onClick={() => setMenu(!menu)} className="rounded-lg p-2 hover:bg-well">{menu ? <XIcon size={22} /> : <ListIcon size={22} />}</button></div>
      </header>
      <aside className={cn('shrink-0 flex-col p-4 lg:flex', small ? 'lg:w-20' : 'lg:w-62', menu ? 'fixed inset-x-0 bottom-0 top-14 z-40 flex animate-enter bg-frame' : 'hidden')}>
        <div className={cn('hidden items-center border-b border-dashed border-input pb-4 lg:flex', small ? 'flex-col gap-3' : 'justify-between')}>
          <Link href="/dashboard" aria-label={APP_NAME} className="rounded-lg">{small ? <LogoMark /> : <Logo />}</Link>
          <button aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => { localStorage.setItem('sidebar', collapsed ? 'big' : 'small'); setCollapsed(!collapsed); }} className="rounded-full bg-raised p-2 text-menu shadow-soft hover:shadow-lift">
            <CaretDoubleLeftIcon size={12} className={cn('transition-transform duration-300 ease-enter', collapsed && 'rotate-180')} />
          </button>
        </div>
        <button onClick={() => setSearch(true)} aria-label={small ? 'Search' : undefined} aria-keyshortcuts="Control+K" className={cn('mt-4 flex h-10 shrink-0 items-center gap-2 rounded-xl border border-border bg-well px-3 text-sm text-menu transition-colors duration-200 hover:bg-segment', small && 'justify-center px-0')}>
          <MagnifyingGlassIcon size={16} />{!small && <><span className="flex-1 text-left">Search</span><kbd className="rounded-md bg-panel px-1.5 py-0.5 font-sans text-xs">Ctrl K</kbd></>}
        </button>
        {/* What shows depends on the role and the plan, so the list appears once those are known instead of growing. */}
        {!me ? <div aria-hidden className="mt-4 min-h-0 flex-1 space-y-2 overflow-hidden pt-5">{Array.from({ length: 9 }, (_, i) => <div key={i} className="h-8 rounded-xl bg-well" />)}</div> : <Menu path={path}>
          {pinned.length > 0 && <>{!small && <p className="px-1 pb-1 text-xs uppercase tracking-wider text-muted-foreground">Pinned</p>}{pinned.map(link)}</>}
          {!small && <p className={cn('px-1 pb-1 text-xs uppercase tracking-wider text-muted-foreground', pinned.length > 0 && 'pt-4')}>Workspace</p>}
          {NAV.filter(rest).map(link)}
          {GROUPS.map(([name, all]) => {
            const items = all.filter(rest), shown = small || unfolded.includes(name), count = items.reduce((n, i) => n + waiting(i.href), 0);
            return items.length > 0 && <div key={name} className="flex shrink-0 flex-col gap-0.5">
              {!small && <button type="button" aria-expanded={shown} onClick={(e) => { const group = e.currentTarget.parentElement; fold(name); requestAnimationFrame(() => group?.scrollIntoView({ block: 'nearest' })); }} className="mt-2 flex h-9 items-center gap-2 rounded-xl px-1 text-xs uppercase tracking-wider text-muted-foreground transition-colors duration-200 hover:bg-well hover:text-foreground">
                <span className="flex-1 text-left">{name}</span>{!shown && count > 0 && <span className="rounded-full bg-primary px-2 font-medium leading-5 text-primary-foreground">{count}<span className="sr-only"> waiting</span></span>}<CaretDownIcon size={12} className={cn('mr-2 transition-transform duration-300 ease-enter', shown && 'rotate-180')} /></button>}
              {shown && items.map(link)}
            </div>;
          })}
          {SETTINGS.filter(rest).map(link)}
        </Menu>}
        {!small && <UpgradeCard />}
        <div className="mt-auto border-t border-dashed border-input pt-3">
          <DropdownMenu>
            <DropdownMenuTrigger className={cn('flex w-full items-center gap-3 rounded-xl p-1.5 text-left hover:bg-well', small && 'justify-center')}>
              <Avatar name={me?.name ?? ''} /><span className="sr-only">Account menu</span>
              {!small && <><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{me?.name ?? '\u00a0'}</span><span className="block truncate text-xs text-muted-foreground">{me?.workspace.name}</span><span className="block truncate text-xs text-muted-foreground">{me ? standing(me) : '\u00a0'}</span></span><DotsThreeVerticalIcon size={18} /></>}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              {me && <><div className="space-y-0.5 px-2 py-1.5 text-sm"><p className="font-medium">{me.name}</p><p className="text-xs text-menu wrap-anywhere">{me.email}</p><p className="pt-1 text-xs text-menu wrap-anywhere">{me.workspace.name}, {standing(me)}</p></div><DropdownMenuSeparator /></>}
              {me && me.workspaces.length > 1 && <><DropdownMenuLabel>Switch workspace</DropdownMenuLabel>{me.workspaces.map((w) => <DropdownMenuItem key={w.id} disabled={w.id === me.workspace.id} onSelect={() => void switchTo(w.id)}><UsersThreeIcon /><span className="min-w-0 flex-1"><span className="block truncate">{w.name}</span><span className="block text-xs text-menu">{ROLES[w.role].name}</span></span>{w.id === me.workspace.id && <CheckIcon aria-label="Current" />}</DropdownMenuItem>)}<DropdownMenuSeparator /></>}
              {me && !me.sso && <DropdownMenuItem onSelect={() => setOpening(true)}><PlusIcon />New workspace</DropdownMenuItem>}
              <DropdownMenuItem asChild><Link href="/settings"><GearSixIcon />Settings</Link></DropdownMenuItem>
              <DropdownMenuItem onSelect={async () => {
                await stopAlerts().catch(() => {}); // the next person on this device gets their own
                await api('/auth/logout', { method: 'POST', body: {} }).catch(() => {});
                try { localStorage.removeItem(SEEN); } catch { /* storage can be switched off */ }
                await mutate(() => true, undefined, { revalidate: false });
                window.location.assign('/login'); // full load, so no private data stays in memory
              }}><SignOutIcon />Log out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>
      <main id="main" className="min-h-0 min-w-0 flex-1 overflow-hidden rounded-t-panel bg-panel shadow-soft lg:my-2 lg:mr-2 lg:rounded-panel">{me?.needs ? <Gate me={me} /> : <div className="flex h-full flex-col"><Closing me={me} /><div className="min-h-0 flex-1">{children}</div></div>}</main>
      <LiveAlerts /><Help /><SearchDialog open={search} onOpenChange={setSearch} />
      <Dialog open={opening} onOpenChange={setOpening}><DialogContent><DialogTitle>New workspace</DialogTitle><DialogDescription>It has its own documents, team and plan. Switch between workspaces from this menu.</DialogDescription>{opening && <NewWorkspace />}</DialogContent></Dialog>
    </div>
  );
}
/** The role of this person and the plan of the workspace. */
const standing = (me: UserDto) => `${ROLES[me.workspace.role].name}, ${PLAN_TITLES[me.workspace.plan.name]} ${me.workspace.plan.status === 'trial' ? 'trial' : 'plan'}`;
/** The main menu. Its lower edge fades while there is more to scroll to, and the current page is always in view. */
function Menu({ path, children }: { path: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null), [more, setMore] = useState(false);
  const look = () => { const n = ref.current; if (n) setMore(n.scrollHeight - n.scrollTop - n.clientHeight > 8); };
  useEffect(() => { const n = ref.current!, o = new ResizeObserver(look); o.observe(n); return () => o.disconnect(); }, []);
  useEffect(() => { ref.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }); }, [path]);
  useEffect(look); // a group that opens or folds changes the length
  return <nav ref={ref} onScroll={look} aria-label="Main" className={cn('-mx-1 mt-4 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1 pb-3', more && 'mask-b-from-[calc(100%-3.5rem)]')}>{children}</nav>;
}
function NewWorkspace() {
  const f = useZodForm(newWorkspaceBody, async (body) => { await api('/workspaces', json(body)); window.location.assign('/dashboard'); });
  return <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Name" name="name" maxLength={80} autoFocus error={f.errors.name} /><SubmitButton busy={f.busy}>Make workspace</SubmitButton></form>;
}
/** The team asks for a safer login. Nothing else opens until that is done. */
function Gate({ me }: { me: UserDto }) {
  const [busy, setBusy] = useState(false), others = me.workspaces.filter((w) => w.id !== me.workspace.id);
  return <div className="h-full overflow-y-auto"><title>One more step</title><div className="mx-auto flex min-h-full max-w-2xl animate-enter flex-col justify-center gap-6 px-4 py-10">
    <div className="space-y-2"><h1 className="text-3xl">One more step</h1><p className="text-muted-foreground">{me.needs === 'SSO' ? `${me.workspace.name} logs in through its own identity provider. Continue there to open it.` : `${me.workspace.name} asks everyone to use two factor login. Set it up to continue.`}</p></div>
    {me.needs === 'SSO' ? <Button size="lg" disabled={busy} onClick={async () => { setBusy(true); try { window.location.assign((await api<{ url: string }>('/auth/sso/start', json({ email: me.email }))).url); } catch (e) { toast.error(errorMessage(e)); setBusy(false); } }}>{busy ? 'One moment' : 'Use single sign on'}</Button> : <TwoFactor on={false} done={() => window.location.reload()} />}
    {others.length > 0 && <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-muted-foreground">Or open another workspace:</span>{others.map((w) => <Button key={w.id} size="sm" variant="outline" onClick={() => void switchTo(w.id)}><BuildingsIcon />{w.name}</Button>)}</div>}
  </div></div>;
}
function Closing({ me }: { me: UserDto | undefined }) {
  const at = useSettings().data?.deleteAt ?? me?.deleteAt;
  if (!at || !me) return null;
  const owner = me.workspace.can.includes('transfer'), account = at === me.deleteAt;
  return <p role="status" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-danger-soft px-4 py-2 text-sm text-destructive">{account ? 'Your account' : me.workspace.name} will be deleted on {shortDate(at)}.{(account || owner) && <Link href={account ? '/settings' : '/settings/data'} className="font-medium underline">{account ? 'Keep it' : 'Keep it or download your data'}</Link>}</p>;
}
/** A full load, so nothing from the other workspace stays on screen. */
async function switchTo(workspaceId: string) { try { await api('/workspace/switch', json({ workspaceId })); window.location.assign('/dashboard'); } catch (e) { toast.error(errorMessage(e)); } }
function UpgradeCard() {
  const { data: me } = useMe(), plan = me?.workspace.plan;
  if (!plan || !me.workspace.can.includes('billing') || (plan.status !== 'free' && plan.status !== 'trial' && plan.status !== 'past_due')) return null;
  const days = plan.trialEndsAt ? Math.max(0, Math.ceil((Date.parse(plan.trialEndsAt) - Date.now()) / 86_400_000)) : 0, max = plan.limits.documents;
  return (
    <div className="mb-3 mt-1 flex shrink-0 animate-enter items-center gap-2 rounded-2xl bg-[#1d2927] py-2 pl-3 pr-2 text-white shadow-soft">
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{plan.status === 'trial' ? `${PLAN_TITLES[plan.name]} trial` : plan.status === 'past_due' ? 'Payment failed' : `${PLAN_TITLES[plan.name]} plan`}</p>
        <p className="truncate text-xs text-white/80">{plan.status === 'trial' ? `${plural(days, 'day')} left` : plan.status === 'past_due' ? 'Update your card' : max !== null ? `${Math.min(plan.sentThisMonth, max)} of ${max} sent` : ''}</p></div>
      <Link href="/billing" className="flex h-8 shrink-0 items-center justify-center rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-shadow duration-200 hover:shadow-glow">See plans</Link>
    </div>
  );
}
export function PageFrame({ title, tab = title, action, children }: { title: string; /** The name in the browser tab, when it says more than the heading. */ tab?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <title>{`${tab} | ${APP_NAME}`}</title>
      <div className="flex min-h-16 items-center justify-between gap-4 border-b px-4 py-3 sm:px-8 lg:px-10"><h1 className="text-xl">{title}</h1><div className="flex items-center gap-2">{action}<HelpButton className="rounded-xl border p-2.5 transition-colors duration-200 hover:bg-segment max-sm:hidden" /><Bell /></div></div>
      <div tabIndex={0} role="group" aria-label={title} className="min-h-0 flex-1 space-y-8 overflow-y-auto px-4 py-6 outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50 sm:px-8 lg:px-10">{children}</div>
    </div>
  );
}
