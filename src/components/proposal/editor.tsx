'use client';
import { HelpButton } from '@/components/app/help';
import { type Block, defaultSelection, emptyVariables, type LibraryItemDto, libraryBody, priceVariables, type ProposalDetailDto, type Selection, tablesOf, VARIABLES } from '@/shared';
import { ArrowDownIcon, ArrowLeftIcon, ArrowUpIcon, BookmarkSimpleIcon, CalculatorIcon, CalendarDotsIcon, ChatCircleIcon, ColumnsIcon, CopyIcon, DotsSixVerticalIcon, DotsThreeIcon, DownloadSimpleIcon, EyeIcon, FilePlusIcon, type Icon, ImageIcon, PlusIcon, SlidersHorizontalIcon, StackIcon, TableIcon, TagIcon, TextTIcon, TrashIcon, VideoCameraIcon, XIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type DragEvent, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import useSWR, { mutate as refresh } from 'swr';
import { Confirm } from '@/components/app/parts';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { cardGradient, proposalStatus, StatusPill } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, ApiError, errorMessage, json } from '@/lib/api';
import { shortDate } from '@/lib/format';
import { refreshProposals } from '@/lib/hooks';
import { BLOCK_NAME, BlockEdit, usePicture } from './blocks';
import { Comments, type Target, useComments } from './comments';
import { Design, Details } from './details';
import { restoreVersion, Versions } from './history';
import { openPdf } from './pdf';
import { freshBlock, newBlock, useProposalDraft } from './use-proposal';
import { ProposalStyle, ProposalView, themeStyle } from './view';

const PALETTE: { type: Block['type']; icon: Icon }[] = [{ type: 'text', icon: TextTIcon }, { type: 'pricing', icon: TagIcon }, { type: 'image', icon: ImageIcon }, { type: 'video', icon: VideoCameraIcon }, { type: 'calculator', icon: CalculatorIcon }, { type: 'embed', icon: CalendarDotsIcon }, { type: 'table', icon: TableIcon }, { type: 'columns', icon: ColumnsIcon }, { type: 'pagebreak', icon: FilePlusIcon }];
const TABS = ['Add', 'Details', 'Design', 'Comments', 'Versions'] as const;
type Tab = (typeof TABS)[number];
type Drag = { move: string } | { type: Block['type'] } | { blocks: Block[] };

export function ProposalEditor({ start, comments, onChange }: { start: ProposalDetailDto; comments: boolean; onChange: (p: ProposalDetailDto) => void }) {
  const router = useRouter(), [p, setP] = useState(start), d = useProposalDraft(start, setP), { content: c } = d, template = p.status === 'TEMPLATE';
  const [tab, setTab] = useState<Tab>(comments ? 'Comments' : 'Add'), [panel, setPanel] = useState(comments), [target, setTarget] = useState<Target>(null), [active, setActive] = useState<string | null>(null);
  const [urls, setUrls] = useState(start.assets), [preview, setPreview] = useState<ProposalDetailDto | null>(null), [sending, setSending] = useState(false), [removing, setRemoving] = useState(false), [keeping, setKeeping] = useState<Block | null>(null), [busy, setBusy] = useState(false);
  const drag = useRef<Drag | null>(null), [over, setOver] = useState<number | null>(null), canvas = useRef<HTMLDivElement>(null), openCount = useComments(p.id).data?.items.filter((x) => !x.parentId && x.state === 'OPEN').length ?? 0;
  const assets = { urls: { ...p.assets, ...urls }, add: (id: string, url: string) => setUrls((u) => ({ ...u, [id]: url })) }, pic = usePicture(assets), custom = Object.keys(c.variables);
  const variables = useMemo(() => { try { return { ...p.variables, ...c.variables, 'client.name': c.client.name, 'client.company': c.client.company, 'client.email': c.client.email ?? '', 'proposal.title': c.title, ...priceVariables(c) }; } catch { return p.variables; } }, [p.variables, c]);

  const show = (id: string) => { setActive(id); requestAnimationFrame(() => { const el = canvas.current?.querySelector<HTMLElement>(`[data-block="${id}"]`); el?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el?.querySelector<HTMLElement>('[contenteditable=true], input:not([type=file]), textarea')?.focus({ preventScroll: true }); }); };
  /** New blocks go where they were dropped, or below the block in use. */
  const insert = (blocks: Block[], at?: number) => { if (!blocks.length) return; d.setBlocks((all) => { const i = at ?? (all.findIndex((b) => b.id === active) + 1 || all.length); return [...all.slice(0, i), ...blocks, ...all.slice(i)]; }); setPanel(false); show(blocks[0]!.id); };
  const add = (type: Block['type'], at?: number) => (type === 'image' ? pic.choose((b) => insert([b], at)) : insert([newBlock[type]()], at));
  const move = (id: string, to: number) => d.setBlocks((all) => { const from = all.findIndex((b) => b.id === id), rest = all.filter((b) => b.id !== id); rest.splice(to > from ? to - 1 : to, 0, all[from]!); return rest; });
  const place = (e: DragEvent) => { const rows = [...canvas.current!.querySelectorAll<HTMLElement>('[data-block]')], i = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; }); return i < 0 ? rows.length : i; };
  const drop = (e: DragEvent) => { e.preventDefault(); const x = drag.current, at = place(e); drag.current = null; setOver(null); if (!x) return; if ('move' in x) move(x.move, at); else if ('type' in x) add(x.type, at); else insert(x.blocks.map(freshBlock), at); };
  const lift = (x: Drag, name: string) => ({ draggable: true, onDragStart: (e: DragEvent) => { drag.current = x; e.dataTransfer.effectAllowed = 'move' as const; e.dataTransfer.setData('text/plain', name); if ('move' in x) { const el = (e.currentTarget as HTMLElement).closest('[data-block]'); if (el) e.dataTransfer.setDragImage(el, 20, 20); } }, onDragEnd: () => { drag.current = null; setOver(null); } });

  const guard = async (fn: () => Promise<unknown>) => { setBusy(true); try { await d.flush(); await fn(); } catch (e) { toast.error(errorMessage(e)); } setBusy(false); };
  const openPreview = () => guard(async () => setPreview(await api<ProposalDetailDto>(`/proposals/${p.id}`)));
  const copy = (asTemplate: boolean) => guard(async () => { const x = await api<ProposalDetailDto>('/proposals', json({ from: p.id, template: asTemplate })); void refreshProposals(); toast(asTemplate ? 'Saved as a template.' : template ? 'A new proposal is ready.' : 'This is the copy.'); router.push(`/proposals/${x.id}`); });
  const shown = proposalStatus(p.status), errorAt = (i: number) => Object.entries(d.errors).find(([k]) => k.startsWith(`blocks.${i}.`))?.[1];
  const openPanel = (t: Tab) => { setTab(t); setPanel(true); };
  return (
    <div className="flex h-full flex-col"><title>{c.title || 'Proposal'}</title>{pic.field}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-3 sm:px-6" style={{ background: cardGradient(shown.status) }}>
        <Link href={template ? '/proposals?tab=templates' : '/proposals'} aria-label="Back to proposals" className="rounded-lg p-2 hover:bg-raised"><ArrowLeftIcon size={18} /></Link>
        <div className="min-w-0 flex-1 basis-52"><h1 className="sr-only">{c.title || 'Proposal'}</h1><div className="flex items-center gap-3"><input aria-label="Title" value={c.title} maxLength={200} aria-invalid={!!d.errors.title} onChange={(e) => d.set({ title: e.target.value })} className="w-full min-w-0 max-w-md truncate rounded-lg bg-transparent px-2 py-1 text-lg outline-none transition-colors duration-200 hover:bg-raised/70 focus:bg-raised focus-visible:ring-[3px] focus-visible:ring-ring/50" /><StatusPill {...shown} className="shrink-0 bg-panel max-sm:hidden" /></div>
          <p role="status" className={cn('px-2 text-xs text-menu', (d.problem || !d.valid) && 'text-destructive')}>{d.saveText}{d.problem?.conflict && <button type="button" className="ml-2 underline" onClick={() => void api<ProposalDetailDto>(`/proposals/${p.id}`).then((x) => (x.status === 'DRAFT' || x.status === 'TEMPLATE' ? d.replace(x) : onChange(x)), (e) => toast.error(errorMessage(e)))}>Load the newest version</button>}</p></div>
        <div className="flex items-center gap-2">
          <HelpButton className="shrink-0 rounded-lg p-2 hover:bg-segment" />
          <Button variant="outline" disabled={busy} onClick={openPreview} aria-label="Preview"><EyeIcon /><span className="max-sm:hidden">Preview</span></Button>
          {template ? <Button disabled={busy} onClick={() => void copy(false)}>Use template</Button> : <Button disabled={busy} onClick={() => void guard(async () => setSending(true))}>Send</Button>}
          <DropdownMenu><DropdownMenuTrigger aria-label="More actions" className="rounded-lg border bg-panel p-2.5 hover:bg-segment"><DotsThreeIcon size={18} weight="bold" /></DropdownMenuTrigger><DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => void guard(() => openPdf(`/proposals/${p.id}/pdf`))}><DownloadSimpleIcon />Download as PDF</DropdownMenuItem>{!template && <><DropdownMenuItem onSelect={() => void copy(false)}><CopyIcon />Duplicate</DropdownMenuItem><DropdownMenuItem onSelect={() => void copy(true)}><StackIcon />Save as a template</DropdownMenuItem></>}
            {!p.events.length && <><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}><TrashIcon />Delete</DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu>
        </div>
      </header>
      {p.approvals.some((a) => a.status === 'REJECTED') && <p role="status" className="border-b bg-tile px-6 py-3 text-sm">{(() => { const a = p.approvals.findLast((x) => x.status === 'REJECTED')!; return <><strong className="font-medium">{a.decidedBy ?? a.approver.name} sent this back:</strong> {a.note}</>; })()}</p>}
      <div className="flex min-h-0 flex-1">
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-frame px-3 py-6 sm:px-8" onDragOver={(e) => { if (!drag.current) return; e.preventDefault(); const at = place(e); if (at !== over) setOver(at); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }} onDrop={drop}>
          <div ref={canvas} style={themeStyle(c.theme)} className="pp mx-auto max-w-3xl rounded-card paper bg-white px-4 py-10 shadow-soft sm:px-12"><ProposalStyle />
            <p className="!mb-6 text-[2.4em] leading-tight font-medium break-words" aria-hidden>{c.title}</p>
            {!c.blocks.length && <div className="rounded-2xl border border-dashed p-10 text-center text-base text-muted-foreground">Drag something here, or press Add.</div>}
            {c.blocks.map((b, i) => { const label = `${BLOCK_NAME[b.type]} ${i + 1}`, wrong = errorAt(i); return (
              <div key={`${d.epoch}:${b.id}`} data-block={b.id} role="group" aria-label={label} onFocusCapture={() => setActive(b.id)} className={cn('group/block relative -mx-2 rounded-2xl border border-transparent px-2 py-1 transition-colors duration-200 hover:border-border focus-within:border-border', wrong && 'border-destructive!')}>
                {over === i && <span aria-hidden className="absolute inset-x-0 -top-0.5 h-1 rounded-full bg-ring" />}
                <div className="absolute -top-4 right-3 z-10 flex rounded-lg border bg-raised opacity-0 shadow-soft transition-opacity duration-200 focus-within:opacity-100 group-focus-within/block:opacity-100 group-hover/block:opacity-100" style={{ fontFamily: 'var(--font-jakarta)', fontSize: 14 }}>
                  <span {...lift({ move: b.id }, label)} title="Drag to move" aria-hidden className="cursor-grab p-1.5 text-menu active:cursor-grabbing"><DotsSixVerticalIcon size={16} weight="bold" /></span>
                  <DropdownMenu><DropdownMenuTrigger aria-label={`Actions for ${label}`} className="rounded-lg p-1.5 text-menu hover:bg-segment"><DotsThreeIcon size={16} weight="bold" /></DropdownMenuTrigger><DropdownMenuContent align="end">
                    <DropdownMenuItem disabled={!i} onSelect={() => move(b.id, i - 1)}><ArrowUpIcon />Move up</DropdownMenuItem><DropdownMenuItem disabled={i === c.blocks.length - 1} onSelect={() => move(b.id, i + 2)}><ArrowDownIcon />Move down</DropdownMenuItem><DropdownMenuItem onSelect={() => insert([freshBlock(b)], i + 1)}><CopyIcon />Duplicate</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => { setTarget({ blockId: b.id, suggest: false }); openPanel('Comments'); }}><ChatCircleIcon />Comment</DropdownMenuItem><DropdownMenuItem onSelect={() => setKeeping(b)}><BookmarkSimpleIcon />Save to library</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onSelect={() => { const at = i; d.setBlocks((all) => all.filter((x) => x.id !== b.id)); toast(`${BLOCK_NAME[b.type]} deleted.`, { action: { label: 'Undo', onClick: () => d.setBlocks((all) => [...all.slice(0, at), b, ...all.slice(at)]) } }); }}><TrashIcon />Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
                </div>
                <BlockEdit block={b} label={label} currency={c.currency} assets={assets} custom={custom} error={wrong} onChange={(n) => d.setBlocks((all) => all.map((x) => (x.id === n.id ? n : x)))} />
              </div>); })}
            {over !== null && over >= c.blocks.length && <span aria-hidden className="mt-1 block h-1 rounded-full bg-ring" />}
          </div>
          <div className="mx-auto mt-4 flex max-w-3xl justify-center gap-2 pb-16 xl:hidden"><Button variant="outline" onClick={() => openPanel('Add')}><PlusIcon />Add</Button><Button variant="outline" onClick={() => openPanel('Details')}><SlidersHorizontalIcon />Client and settings</Button></div>
        </div>
        <aside aria-label="Proposal tools" className={cn('min-h-0 w-full flex-col border-l bg-panel xl:flex xl:w-92 xl:shrink-0', panel ? 'fixed inset-0 z-40 flex animate-enter xl:static xl:animate-none' : 'hidden')}>
          <div className="flex items-center gap-1 border-b p-3"><div role="group" aria-label="Tools" className="flex min-w-0 flex-1 overflow-x-auto rounded-xl bg-segment p-1">{TABS.filter((t) => !(template && t === 'Comments')).map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)} className={cn('flex h-8 flex-1 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-[13px] transition-[background-color,box-shadow] duration-200', tab === t ? 'bg-raised shadow-soft' : 'text-menu hover:text-foreground')}>{t}{t === 'Comments' && openCount > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{openCount}</span>}</button>)}</div><button type="button" aria-label="Close" onClick={() => setPanel(false)} className="rounded-lg p-2 hover:bg-segment xl:hidden"><XIcon size={18} /></button></div>
          <div tabIndex={0} role="region" aria-label={tab} className="min-h-0 flex-1 overflow-y-auto p-5 outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50">
            {tab === 'Add' && <div className="space-y-6"><div className="grid grid-cols-2 gap-2">{PALETTE.map(({ type, icon: I }, i) => <button key={type} type="button" {...lift({ type }, BLOCK_NAME[type])} disabled={pic.busy} onClick={() => add(type)} style={{ '--i': i } as React.CSSProperties} className="stagger flex h-22 animate-enter cursor-grab flex-col items-center justify-center gap-2 rounded-2xl border bg-tile text-sm transition-[box-shadow,background-color] duration-200 hover:bg-raised hover:shadow-lift active:cursor-grabbing"><I size={22} />{BLOCK_NAME[type]}</button>)}</div><p className="text-sm text-muted-foreground">Drag a part to its place, or press it to add it below the part you are in.</p><Library lift={(x, n) => lift({ blocks: x }, n)} add={(x) => insert(x.map(freshBlock))} onAssets={(a) => setUrls((u) => ({ ...a, ...u }))} /></div>}
            {tab === 'Details' && <Details d={d} template={template} variables={variables} />}
            {tab === 'Design' && <Design c={c} set={d.set} />}
            {tab === 'Comments' && <Comments p={p} blocks={c.blocks} variables={variables} target={target} setTarget={setTarget} before={async () => { await d.flush(); return d.revision.current; }} onApplied={async () => d.replace(await api(`/proposals/${p.id}`))} />}
            {tab === 'Versions' && <Versions p={p} restore={async (n) => { await d.flush(); d.replace(await restoreVersion(p.id, n, d.revision.current)); }} />}
          </div>
        </aside>
      </div>
      <Preview p={preview} close={() => setPreview(null)} />
      <SendDialog id={p.id} open={sending} close={() => setSending(false)} d={d} variables={variables} toDetails={() => { setSending(false); openPanel('Details'); }} onSent={(x) => { void refreshProposals(); onChange(x); }} />
      <SaveToLibrary block={keeping} close={() => setKeeping(null)} flush={d.flush} />
      <Confirm open={removing} onClose={() => setRemoving(false)} title={template ? 'Delete this template?' : 'Delete this draft?'} text="It is deleted for good, with its versions and comments." yes="Delete" act={async () => { await d.flush().catch(() => {}); await api(`/proposals/${p.id}`, json({}, 'DELETE')); await refreshProposals(); router.replace(template ? '/proposals?tab=templates' : '/proposals'); }} />
    </div>
  );
}
function Preview({ p, close }: { p: ProposalDetailDto | null; close: () => void }) {
  const [picked, setPicked] = useState<Selection>({}); useEffect(() => { if (p) setPicked(defaultSelection(tablesOf(p.content))); }, [p]);
  const ready = p && tablesOf(p.content).every((t) => t.items.every((i) => picked[i.id]));
  return <Dialog open={!!p} onOpenChange={(o) => !o && close()}><DialogContent className="flex h-[94dvh] flex-col sm:max-w-5xl"><DialogTitle>Preview</DialogTitle><DialogDescription>This is what your client sees. You can try the choices.</DialogDescription><div tabIndex={0} role="region" aria-label="Preview of the proposal" className="min-h-0 flex-1 overflow-y-auto rounded-2xl bg-frame p-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-6">{ready && <ProposalView content={p.content} variables={p.variables} assets={p.assets} selection={picked} onSelect={setPicked} className="mx-auto max-w-3xl" />}</div></DialogContent></Dialog>;
}
function SendDialog({ id, open, close, d, variables, toDetails, onSent }: { id: string; open: boolean; close: () => void; d: ReturnType<typeof useProposalDraft>; variables: Record<string, string>; toDetails: () => void; onSent: (p: ProposalDetailDto) => void }) {
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<ApiError | null>(null), { content: c } = d, missing = emptyVariables(c, variables), needsClient = !c.client.name.trim() || !c.client.email, until = new Date(Date.now() + c.validDays * 86_400_000).toISOString();
  useEffect(() => { if (open) setProblem(null); }, [open]);
  const go = async (what: 'send' | 'approval') => { setBusy(true); setProblem(null); try { const x = await api<ProposalDetailDto>(`/proposals/${id}/${what}`, json({ revision: d.revision.current })); toast(what === 'send' ? `Sent to ${x.client.name}.` : x.status === 'APPROVED' ? 'No approval by someone else is needed. You can send it now.' : 'Sent for approval. We tell you when it is decided.'); close(); onSent(x); } catch (e) { setProblem(e instanceof ApiError ? e : new ApiError(0, '', errorMessage(e))); } setBusy(false); };
  const review = problem?.code === 'APPROVAL_NEEDED';
  return <Dialog open={open} onOpenChange={(o) => !o && !busy && close()}><DialogContent><DialogTitle>{review ? 'This needs approval first' : 'Send this proposal?'}</DialogTitle><DialogDescription>{review ? problem.message : needsClient ? 'Add who it is for first.' : `${c.client.name} gets an email with a private link. They can read, accept, sign${c.payment.kind === 'NONE' ? '' : ' and pay'} on one page.`}</DialogDescription>
    {!review && <FormProblem>{problem?.message}</FormProblem>}
    {missing.length > 0 && <FormProblem>These variables have no value yet: {missing.map((k) => VARIABLES[k] ?? k.replaceAll('_', ' ')).join(', ')}.</FormProblem>}
    {!needsClient && !review && <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-2xl bg-tile p-4 text-sm [&>dt]:text-muted-foreground"><dt>To</dt><dd className="min-w-0 break-words">{c.client.name}, {c.client.email}</dd><dt>Total</dt><dd>{variables.total}{variables.monthly && /[1-9]/.test(variables.monthly) && `, ${variables.monthly} per month`}{variables.yearly && /[1-9]/.test(variables.yearly) && `, ${variables.yearly} per year`}</dd><dt>Open until</dt><dd>{shortDate(until)}</dd></dl>}
    <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={close}>Not yet</Button>{needsClient || missing.length > 0 ? <Button onClick={toDetails}>Open details</Button> : review ? <Button disabled={busy} onClick={() => void go('approval')}>{busy ? 'One moment' : 'Ask for approval'}</Button> : <Button disabled={busy} onClick={() => void go('send')}>{busy ? 'Sending' : 'Send now'}</Button>}</div></DialogContent></Dialog>;
}
function Library({ lift, add, onAssets }: { lift: (b: Block[], name: string) => object; add: (b: Block[]) => void; onAssets: (a: Record<string, string>) => void }) {
  const { data } = useSWR<{ items: LibraryItemDto[]; assets: Record<string, string> }>('/library', api, { revalidateOnFocus: false }), told = useRef(onAssets); told.current = onAssets;
  useEffect(() => { if (data) told.current(data.assets); }, [data]);
  return <section className="space-y-3"><h2 className="text-base">Library</h2>{data && !data.items.length ? <p className="text-sm text-muted-foreground">Save a part you use often. Open its menu and choose Save to library.</p> : <ul className="space-y-2">{data?.items.map((x) => <li key={x.id}><button type="button" {...lift(x.blocks, x.name)} onClick={() => add(x.blocks)} className="flex w-full cursor-grab items-center gap-3 rounded-xl border bg-tile px-3 py-2.5 text-left text-sm transition-[background-color,box-shadow] duration-200 hover:bg-raised hover:shadow-soft"><BookmarkSimpleIcon size={17} className="shrink-0" /><span className="min-w-0 flex-1 truncate">{x.name}</span><PlusIcon size={14} /></button></li>)}</ul>}</section>;
}
function SaveToLibrary({ block, close, flush }: { block: Block | null; close: () => void; flush: () => Promise<void> }) {
  const f = useZodForm(libraryBody, async (body) => { await flush(); await api('/library', json(body)); await refresh('/library'); toast('Saved to the library.'); close(); }, () => ({ blocks: block ? [block] : [], shared: true }));
  return <Dialog open={!!block} onOpenChange={(o) => !o && close()}><DialogContent><DialogTitle>Save to library</DialogTitle><DialogDescription>Your team can add this part to any proposal. You can change that under Catalogue.</DialogDescription><form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message ?? f.errors.blocks}</FormProblem><FormField label="Name" name="name" maxLength={100} autoFocus error={f.errors.name} /><SubmitButton busy={f.busy}>Save</SubmitButton></form></DialogContent></Dialog>;
}
