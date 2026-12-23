'use client';
import { HelpButton } from '@/components/app/help';
import { checkRules, displayedSize, type DocumentDetailDto, type EnvelopeDetailDto, type FieldInput, type FieldOptions, type FieldType, isFieldFilled, isImageField, MAX_FIELDS, SELF_FIELDS, type SignatureDto, type SignatureKind } from '@/shared';
import { AlignBottomIcon, AlignCenterHorizontalIcon, AlignCenterVerticalIcon, AlignLeftIcon, AlignRightIcon, AlignTopIcon, ArrowLeftIcon, ArrowUUpLeftIcon, ArrowUUpRightIcon, CalendarBlankIcon, CaretCircleDownIcon, CheckSquareIcon, CopyIcon, FunctionIcon, HashIcon, type Icon, LockSimpleIcon, PaperclipIcon, PaperPlaneTiltIcon, RadioButtonIcon, ScribbleIcon, SignatureIcon, StampIcon, TextAaIcon, TextTIcon, TrashIcon, WarningIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type PointerEvent as RPointerEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AiButton, type SuggestedField } from '@/components/app/ai';
import { useFeature } from '@/components/app/parts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, errorMessage, fileBlobUrl, json } from '@/lib/api';
import { refreshDocuments, useSignatures } from '@/lib/hooks';
import { useOtherTab } from '@/lib/other-tab';
import { useFile } from '@/lib/use-file';
import { EditableTitle, OtherTab } from '@/components/app/title';
import { FieldRules } from './field-options';
import { FIELD_LABEL, FieldContent } from './field-view';
import { goToPage, PagesView, ZoomBar } from './pages';
import { SignatureDialog } from './signature-dialog';
import { type Box, covers, freeSpot, textBoxes } from './text-boxes';
import { useFields } from './use-fields';

export interface FieldOwner { id: string; name: string; step: number; color: { ink: string; fill: string; line: string } }
/** Placing fields for other people, instead of filling them in. */
export interface Assign { path: string; people: FieldOwner[]; bar: ReactNode; /** Editing a template, where fields can be fixed. */ template: boolean }

const PALETTE: { type: FieldType; icon: Icon; w: number; h: number }[] = [
  { type: 'SIGNATURE', icon: SignatureIcon, w: 180, h: 54 }, { type: 'INITIALS', icon: TextAaIcon, w: 80, h: 40 },
  { type: 'DATE', icon: CalendarBlankIcon, w: 100, h: 24 }, { type: 'TEXT', icon: TextTIcon, w: 160, h: 24 }, { type: 'CHECKBOX', icon: CheckSquareIcon, w: 18, h: 18 },
  { type: 'NUMBER', icon: HashIcon, w: 100, h: 24 }, { type: 'DROPDOWN', icon: CaretCircleDownIcon, w: 140, h: 24 }, { type: 'RADIO', icon: RadioButtonIcon, w: 18, h: 18 }, { type: 'FORMULA', icon: FunctionIcon, w: 100, h: 24 },
  { type: 'ATTACHMENT', icon: PaperclipIcon, w: 160, h: 24 }, { type: 'STAMP', icon: StampIcon, w: 110, h: 110 }, { type: 'DRAWING', icon: ScribbleIcon, w: 200, h: 120 },
];
/** The button that adds a field. Radio buttons come as a set. */
const ADD_LABEL: Partial<Record<FieldType, string>> = { RADIO: 'Choices', ATTACHMENT: 'File' };
const TEXTUAL: FieldType[] = ['TEXT', 'DATE', 'NUMBER', 'DROPDOWN', 'FORMULA', 'ATTACHMENT'];
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const isImage = (t: FieldType): t is SignatureKind => isImageField(t);
type Handle = 'nw' | 'ne' | 'sw' | 'se';

export function Editor({ doc, reload, assign }: { doc: DocumentDetailDto; reload: () => Promise<unknown>; assign?: Assign }) {
  const { fields, selected, past, future, dispatch, save, flush, revision } = useFields(doc, assign?.path);
  const router = useRouter(), [name, setName] = useState(doc.name);
  const [ownerId, setOwnerId] = useState(assign?.people[0]?.id ?? null);
  const ownerOf = (f: FieldInput) => assign?.people.find((p) => p.id === f.recipientId);
  const attachments = useFeature('attachments'), palette = PALETTE.filter((p) => (assign ? p.type !== 'ATTACHMENT' || attachments : SELF_FIELDS.includes(p.type)));
  /** Set by the template this came from, so it stays as it is. */
  const fixed = (f: FieldInput) => !!assign && !assign.template && f.locked;
  const problems = new Map(assign ? checkRules(fields, assign.people).map((p) => [p.fieldId, p.message]) : []);
  const [sending, setSending] = useState(false);
  // Fields placed before sending belong to nobody yet, so they start with the first signer.
  useEffect(() => { const first = assign?.people[0]?.id; if (first && doc.fields.some((f) => !f.recipientId)) dispatch({ t: 'change', fields: doc.fields.map((f) => (f.recipientId ? f : { ...f, recipientId: first })) }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { data: saved } = useSignatures();
  const file = useFile(`original:${doc.id}`, (p) => fileBlobUrl(doc.id, 'original', p)), pdf = useRef<PDFDocumentProxy | null>(null), [words, setWords] = useState<Record<number, Box[]>>({});
  const [page, setPage] = useState(1), [zoom, setZoom] = useState(1);
  const [ghost, setGhost] = useState<{ type: FieldType; x: number; y: number } | null>(null);
  const [signing, setSigning] = useState<{ field: string; kind: SignatureKind } | null>(null);
  const [confirm, setConfirm] = useState(false), [agreed, setAgreed] = useState(false), [finishing, setFinishing] = useState(false);
  const [extra, setExtra] = useState<SignatureDto[]>([]);
  const lastUsed = useRef<Partial<Record<FieldType, string>>>({});
  const clipboard = useRef<FieldInput[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const live = useRef({ fields, selected }); live.current = { fields, selected };
  const signatures = new Map([...doc.signatures, ...(saved?.items ?? []), ...extra].map((s) => [s.id, s]));
  const chosen = fields.filter((f) => selected.includes(f.id));
  const one = chosen.length === 1 ? chosen[0]! : null;
  const empty = fields.filter((f) => !isFieldFilled(f));
  const hasSignature = fields.some((f) => isImage(f.type));

  // Where the words on this page are, so a new field does not land on them.
  const readWords = (n: number) => { const p = pdf.current; if (p && !words[n]) textBoxes(p, n).then((b) => setWords((w) => ({ ...w, [n]: b })), () => {}); };
  useEffect(() => readWords(page), [page]); // eslint-disable-line react-hooks/exhaustive-deps
  const other = useOtherTab(assign ? `off:${doc.id}` : doc.id);
  useEffect(() => { if (doc.status === 'FAILED' && doc.error) toast.error(doc.error); }, [doc.status, doc.error]);

  const update = (ids: string[], patch: (f: FieldInput) => Partial<FieldInput>) => dispatch({ t: 'change', fields: live.current.fields.map((f) => (ids.includes(f.id) && !fixed(f) ? { ...f, ...patch(f) } : f)) });
  /** Radio buttons of one question share their person and rules. */
  const peers = (f: FieldInput) => (f.type === 'RADIO' ? live.current.fields.filter((x) => x.type === 'RADIO' && x.options.group === f.options.group).map((x) => x.id) : [f.id]);
  const together = () => [...new Set(chosen.flatMap(peers))];
  const options = (f: FieldInput, o: Partial<FieldOptions>) => update('group' in o || 'showIf' in o ? peers(f) : [f.id], (x) => ({ options: { ...x.options, ...o } }));
  /** Another button under the last one of the same question. */
  function addChoice(f: FieldInput) {
    const set = live.current.fields.filter((x) => peers(f).includes(x.id)), last = set.reduce((a, b) => (b.page > a.page || (b.page === a.page && b.yPct > a.yPct) ? b : a));
    if (fields.length >= MAX_FIELDS) return void toast.error(`A document can have up to ${MAX_FIELDS} fields.`);
    const next = { ...last, id: crypto.randomUUID(), locked: !!assign?.template && last.locked, label: `Choice ${set.length + 1}`, yPct: clamp(last.yPct + last.hPct * 1.6, 0, 100 - last.hPct) };
    dispatch({ t: 'change', fields: [...live.current.fields, next], select: [next.id] });
  }
  const remove = () => dispatch({ t: 'change', fields: live.current.fields.filter((f) => fixed(f) || !live.current.selected.includes(f.id)), select: [] });

  /** Adds a field centred on a point given in percent of the page. */
  function place(type: FieldType, n: number, cx: number, cy: number) {
    if (fields.length >= MAX_FIELDS) return void toast.error(`A document can have up to ${MAX_FIELDS} fields.`);
    const size = displayedSize(doc.pages[n - 1]!), p = PALETTE.find((x) => x.type === type)!;
    const wPct = Math.min(90, (p.w / size.width) * 100), hPct = Math.min(90, (p.h / size.height) * 100);
    const signatureId = isImage(type) && type !== 'DRAWING' && !assign ? (lastUsed.current[type] ?? saved?.items.find((x) => x.kind === type && x.isDefault)?.id ?? null) : null;
    const f: FieldInput = { id: crypto.randomUUID(), type, page: n, wPct, hPct, xPct: clamp(cx - wPct / 2, 0, 100 - wPct), yPct: clamp(cy - hPct / 2, 0, 100 - hPct), fontSize: 12, value: type === 'DATE' && !assign ? today() : null, signatureId, recipientId: assign ? ownerId : null, required: type !== 'CHECKBOX', label: '', options: type === 'FORMULA' ? { decimals: 2 } : {}, locked: false };
    if (type === 'RADIO') {
      const used = new Set(live.current.fields.map((x) => x.options.group)); let i = 1; while (used.has(`Question ${i}`)) i++;
      f.label = 'Choice 1'; f.options = { group: `Question ${i}` }; f.yPct = clamp(f.yPct, 0, 100 - hPct * 2.6);
      const second = { ...f, id: crypto.randomUUID(), label: 'Choice 2', yPct: f.yPct + hPct * 1.6 };
      return dispatch({ t: 'change', fields: [...live.current.fields, f, second], select: [f.id] });
    }
    dispatch({ t: 'change', fields: [...live.current.fields, f], select: [f.id] });
    if (isImage(type) && !signatureId && !assign) setSigning({ field: f.id, kind: type });
  }
  /** Suggestions become ordinary fields only here, after the person chose them. */
  function addSuggested(more: SuggestedField[]) {
    const room = MAX_FIELDS - live.current.fields.length, next = more.slice(0, room).map((f): FieldInput => ({ ...f, id: crypto.randomUUID(), fontSize: 12, value: f.type === 'DATE' && !assign ? today() : null, signatureId: null, options: {}, locked: false }));
    if (more.length > room) toast.error(`A document can have up to ${MAX_FIELDS} fields, so some were left out.`);
    dispatch({ t: 'change', fields: [...live.current.fields, ...next], select: next.map((f) => f.id) });
  }
  /** Finds the page under a screen point. */
  function pageAt(x: number, y: number) {
    const el = document.elementsFromPoint(x, y).find((e) => e instanceof HTMLElement && e.dataset.page) as HTMLElement | undefined;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { n: Number(el.dataset.page), cx: ((x - r.left) / r.width) * 100, cy: ((y - r.top) / r.height) * 100 };
  }
  function placeInView(type: FieldType) {
    const s = scroller.current?.getBoundingClientRect(), el = scroller.current?.querySelector(`[data-page="${page}"]`)?.getBoundingClientRect();
    if (!s || !el) return;
    const top = Math.max(s.top, el.top), bottom = Math.min(s.bottom, el.bottom);
    // As close to the middle of what is visible as possible, without covering another field or the words on the page.
    const size = displayedSize(doc.pages[page - 1]!), p = PALETTE.find((x) => x.type === type)!;
    const w = (p.w / size.width) * 100, h = (p.h / size.height) * 100, x = 50 - w / 2, first = clamp((((top + bottom) / 2 - el.top) / el.height) * 100 - h / 2, 0, 100 - h);
    const y = freeSpot({ xPct: x, yPct: first, wPct: w, hPct: h }, live.current.fields.filter((f) => f.page === page), words[page] ?? []);
    place(type, page, 50, y + h / 2);
  }
  function track(e: RPointerEvent, move: (e: PointerEvent) => void, end: (e: PointerEvent, cancelled: boolean) => void) {
    const id = e.pointerId;
    const onMove = (ev: PointerEvent) => { if (ev.pointerId === id) move(ev); };
    const finish = (cancelled: boolean) => (ev: PointerEvent) => { if (ev.pointerId !== id) return; for (const [k, f] of all) window.removeEventListener(k, f as EventListener); end(ev, cancelled); };
    const all = [['pointermove', onMove], ['pointerup', finish(false)], ['pointercancel', finish(true)]] as const;
    for (const [k, f] of all) window.addEventListener(k, f as EventListener);
  }
  function fromPalette(e: RPointerEvent, type: FieldType) {
    if (e.button !== 0 || e.pointerType === 'touch') return; // touch uses tap to add, so the bar can scroll
    const x0 = e.clientX, y0 = e.clientY; let moved = false;
    track(e, (ev) => { moved ||= Math.hypot(ev.clientX - x0, ev.clientY - y0) > 5; if (moved) setGhost({ type, x: ev.clientX, y: ev.clientY }); }, (ev, cancelled) => {
      setGhost(null);
      if (!moved || cancelled) return;
      suppressClick.current = true; setTimeout(() => { suppressClick.current = false; }, 0);
      const at = pageAt(ev.clientX, ev.clientY);
      if (at) place(type, at.n, at.cx, at.cy);
    });
  }
  const suppressClick = useRef(false);

  function dragField(e: RPointerEvent, f: FieldInput, handle?: Handle) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const add = e.shiftKey && !handle;
    const already = selected.includes(f.id);
    const ids = add ? (already ? selected.filter((x) => x !== f.id) : [...selected, f.id]) : already ? selected : [f.id];
    dispatch({ t: 'select', ids });
    if (add || fixed(f)) return;
    const r = (e.currentTarget as HTMLElement).closest('[data-page]')!.getBoundingClientRect();
    const start = live.current.fields, group = start.filter((x) => ids.includes(x.id) && !fixed(x)), moving = new Set(group.map((x) => x.id)), x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    track(e, (ev) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
      moved = true;
      let dx = ((ev.clientX - x0) / r.width) * 100, dy = ((ev.clientY - y0) / r.height) * 100;
      if (handle) {
        const minW = (10 / r.width) * 100, minH = (10 / r.height) * 100;
        let { xPct: l, yPct: t } = f, rr = l + f.wPct, b = t + f.hPct;
        if (handle.includes('w')) l = clamp(l + dx, 0, rr - minW); else rr = clamp(rr + dx, l + minW, 100);
        if (handle.includes('n')) t = clamp(t + dy, 0, b - minH); else b = clamp(b + dy, t + minH, 100);
        return dispatch({ t: 'preview', fields: start.map((x) => (x.id === f.id ? { ...x, xPct: l, yPct: t, wPct: rr - l, hPct: b - t } : x)) });
      }
      dx = clamp(dx, Math.max(...group.map((g) => -g.xPct)), Math.min(...group.map((g) => 100 - g.xPct - g.wPct)));
      dy = clamp(dy, Math.max(...group.map((g) => -g.yPct)), Math.min(...group.map((g) => 100 - g.yPct - g.hPct)));
      dispatch({ t: 'preview', fields: start.map((x) => (moving.has(x.id) ? { ...x, xPct: x.xPct + dx, yPct: x.yPct + dy } : x)) });
    }, () => {
      if (moved) return dispatch({ t: 'commit' });
      dispatch({ t: 'select', ids: [f.id] });
      if (!handle) activate(f, already);
    });
  }
  /** What a plain click on a field does. */
  function activate(f: FieldInput, wasSelected: boolean) {
    if (assign) return;
    if (isImage(f.type) && (!f.signatureId || wasSelected)) setSigning({ field: f.id, kind: f.type });
    if (f.type === 'CHECKBOX') update([f.id], (x) => ({ value: x.value ? null : 'true' }));
    if (f.type === 'TEXT') requestAnimationFrame(() => document.getElementById('field-value')?.focus({ preventScroll: true }));
  }
  function paste(from: FieldInput[]) {
    if (!from.length) return;
    if (live.current.fields.length + from.length > MAX_FIELDS) return void toast.error(`A document can have up to ${MAX_FIELDS} fields.`);
    const copies = from.map((f) => ({ ...f, id: crypto.randomUUID(), locked: !!assign?.template && f.locked, xPct: clamp(f.xPct + 2, 0, 100 - f.wPct), yPct: clamp(f.yPct + 2, 0, 100 - f.hPct) }));
    clipboard.current = copies;
    dispatch({ t: 'change', fields: [...live.current.fields, ...copies], select: copies.map((c) => c.id) });
  }
  type Side = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';
  function align(side: Side) {
    // One field aligns to its page. Several align to the outer edges of the group.
    const l = one ? 0 : Math.min(...chosen.map((f) => f.xPct)), r = one ? 100 : Math.max(...chosen.map((f) => f.xPct + f.wPct));
    const t = one ? 0 : Math.min(...chosen.map((f) => f.yPct)), b = one ? 100 : Math.max(...chosen.map((f) => f.yPct + f.hPct));
    update(selected, (f) => ({ left: { xPct: l }, centerX: { xPct: (l + r - f.wPct) / 2 }, right: { xPct: r - f.wPct }, top: { yPct: t }, centerY: { yPct: (t + b - f.hPct) / 2 }, bottom: { yPct: b - f.hPct } })[side]);
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element).closest('input, textarea, select, [role="dialog"], [contenteditable]')) return;
      const { fields: fs, selected: sel } = live.current, mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), picked = fs.filter((f) => sel.includes(f.id));
      const run = (fn: () => void) => { e.preventDefault(); fn(); };
      if (mod && k === 'z') return run(() => dispatch({ t: e.shiftKey ? 'redo' : 'undo' }));
      if (mod && k === 'y') return run(() => dispatch({ t: 'redo' }));
      if (mod && k === 'v') return run(() => paste(clipboard.current));
      if (!picked.length) return;
      if (mod && k === 'c') return run(() => { clipboard.current = picked; });
      if (mod && k === 'd') return run(() => paste(picked));
      if (k === 'delete' || k === 'backspace') return run(remove);
      if (k === 'escape') return run(() => dispatch({ t: 'select', ids: [] }));
      const d = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, [number, number]>)[k];
      if (d) run(() => { const s = e.shiftKey ? 2 : 0.25; update(sel, (f) => ({ xPct: clamp(f.xPct + d[0] * s, 0, 100 - f.wPct), yPct: clamp(f.yPct + d[1] * s, 0, 100 - f.hPct) })); });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  function goToEmpty() {
    const f = empty[0];
    if (!f) return;
    goToPage(scroller, f.page); dispatch({ t: 'select', ids: [f.id] });
    if (isImage(f.type)) setSigning({ field: f.id, kind: f.type });
  }
  async function finish() {
    setFinishing(true);
    try {
      await flush();
      await api(`/documents/${doc.id}/finalize`, { method: 'POST', body: { revision: revision.current, consent: true } });
      await reload(); void refreshDocuments();
    } catch (e) { toast.error(errorMessage(e)); setConfirm(false); }
    setFinishing(false);
  }
  async function sendToOthers() {
    try {
      await flush();
      const env = await api<EnvelopeDetailDto>('/envelopes', { method: 'POST', body: { documentId: doc.id } });
      void refreshDocuments(); router.push(`/envelopes/${env.id}`);
    } catch (e) { toast.error(errorMessage(e)); setSending(false); }
  }
  const entered = fields.some((f) => f.signatureId || (f.value && f.type !== 'DATE'));
  const tool = 'flex size-9 items-center justify-center rounded-lg text-menu transition-colors duration-200 hover:bg-segment disabled:opacity-35';
  return (
    <div className="flex h-full flex-col">
      {!assign && <title>{name}</title>}
      <div className="flex items-center gap-2 border-b px-3 py-2.5 sm:px-5">
        {!assign && <Link href="/dashboard" aria-label="Back to overview" className="rounded-lg p-2 hover:bg-segment"><ArrowLeftIcon size={18} /></Link>}
        <div className="min-w-0 flex-1">{assign ? assign.bar : <EditableTitle value={name} what="document" onSave={async (next) => { await api(`/documents/${doc.id}`, json({ name: next }, 'PATCH')); setName(next); void refreshDocuments(); }} />}<p role="status" className={cn('text-xs', save.state === 'error' || save.state === 'conflict' ? 'text-destructive' : 'text-muted-foreground')}>{{ saved: 'All changes saved', saving: 'Saving', error: 'Not saved. Trying again.', conflict: 'Changed in another tab' }[save.state]}</p></div>
        <AiButton documentId={doc.id} name={name} kinds={['fields', 'ask', 'summary', 'risks', 'review']} people={assign?.people} onFields={addSuggested} />
        <button className={tool} aria-label="Undo" disabled={!past.length} onClick={() => dispatch({ t: 'undo' })}><ArrowUUpLeftIcon size={18} /></button>
        <button className={tool} aria-label="Redo" disabled={!future.length} onClick={() => dispatch({ t: 'redo' })}><ArrowUUpRightIcon size={18} /></button>
        {!assign && <><HelpButton className="shrink-0 rounded-lg p-2 hover:bg-segment max-sm:hidden" /><Button variant="outline" disabled={save.state === 'conflict'} onClick={() => (entered ? setSending(true) : void sendToOthers())}><PaperPlaneTiltIcon /><span className="max-sm:sr-only">Send to others</span></Button>
        <Button disabled={!hasSignature || save.state === 'conflict'} title={hasSignature ? undefined : 'Add your signature first'} onClick={() => (empty.length ? goToEmpty() : setConfirm(true))}>{empty.length && hasSignature ? `${empty.length} left to fill` : 'Finish'}</Button></>}
      </div>
      {save.state === 'conflict' && <div role="alert" className="flex items-center justify-center gap-4 bg-danger-soft px-4 py-2 text-sm text-destructive">{save.message}<Button size="sm" variant="outline" onClick={() => window.location.reload()}>Reload</Button></div>}
      {other && !assign && save.state !== 'conflict' && <OtherTab what="document" />}
      <div className="flex min-h-0 flex-1 flex-col-reverse lg:flex-row">
        <div className="flex shrink-0 gap-2 overflow-x-auto border-t p-3 lg:w-48 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-t-0 lg:p-4" role="toolbar" aria-label="Add a field">
          {assign && <div className="flex shrink-0 gap-2 border-r pr-3 lg:mb-3 lg:flex-col lg:border-b lg:border-r-0 lg:pb-4 lg:pr-0" role="radiogroup" aria-label="Fields for">
            <p className="hidden text-sm text-muted-foreground lg:block">Fields for</p>
            {assign.people.map((p) => <button key={p.id} role="radio" aria-checked={ownerId === p.id} onClick={() => setOwnerId(p.id)} style={{ background: p.color.fill, color: p.color.ink, borderColor: ownerId === p.id ? p.color.ink : 'transparent' }} className="flex h-11 max-w-40 items-center gap-2 rounded-xl border-2 px-3 text-sm lg:max-w-none"><span className="truncate">{p.name}</span></button>)}
          </div>}
          <p className="hidden pb-1 text-sm text-muted-foreground lg:block">Drag onto the page, or click to add</p>
          {palette.map((p) => <button key={p.type} onPointerDown={(e) => fromPalette(e, p.type)} onClick={() => !suppressClick.current && placeInView(p.type)} className="flex h-11 shrink-0 select-none items-center gap-2.5 rounded-xl border bg-tile px-3 text-sm transition-[box-shadow,border-color] duration-200 hover:border-panel hover:shadow-lift"><p.icon size={18} />{ADD_LABEL[p.type] ?? FIELD_LABEL[p.type]}</button>)}
        </div>
        <div className="relative flex min-h-0 min-w-0 flex-1" onPointerDown={(e) => { if (!(e.target as Element).closest('[data-field], [data-ui]')) dispatch({ t: 'select', ids: [] }); }}>
          <PagesView file={file} onPdf={(p) => { pdf.current = p; readWords(page); }} pages={doc.pages} zoom={zoom} onPage={setPage} scroller={scroller} overlay={(n, size) => fields.filter((f) => f.page === n).map((f) => {
              const on = selected.includes(f.id), who = ownerOf(f), filled = !assign && isFieldFilled(f);
              return (
                <div key={f.id} data-field={f.type} role="button" tabIndex={0} aria-label={`${FIELD_LABEL[f.type]} field${assign ? ` for ${who?.name ?? 'nobody'}${problems.has(f.id) ? ', needs attention' : ''}` : filled ? '' : ', empty'}`} aria-pressed={on}
                  onPointerDown={(e) => dragField(e, f)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible') && !live.current.selected.includes(f.id)) dispatch({ t: 'select', ids: [f.id] }); }}
                  onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); activate(f, true); } }}
                  className={cn('absolute touch-none animate-in fade-in-0 zoom-in-105 transition-none rounded-[3px] outline-1 outline-offset-1 duration-300 ease-enter', fixed(f) ? 'cursor-default' : 'cursor-grab active:cursor-grabbing', on ? 'z-10 outline-2 outline-ring shadow-lift' : filled ? 'outline-dashed outline-transparent hover:outline-ring' : 'outline-dashed outline-ring', !filled && !assign && 'bg-primary/30')}
                  style={{ left: `${f.xPct}%`, top: `${f.yPct}%`, width: `${f.wPct}%`, height: `${f.hPct}%`, ...(assign ? { background: `${who?.color.fill ?? '#eeeeee'}d9`, outlineColor: who?.color.line } : {}) }}>
                  <FieldContent field={f} width={(f.wPct / 100) * size.width} height={(f.hPct / 100) * size.height} signature={f.signatureId ? signatures.get(f.signatureId) : undefined} hint={assign ? f.label || FIELD_LABEL[f.type] : undefined} ink={who?.color.ink} />
                  {problems.has(f.id) && <span aria-hidden className="absolute -left-2 -top-2 flex size-4 items-center justify-center rounded-full bg-destructive text-xs font-semibold leading-none text-white">!</span>}
                  {f.locked && assign && <LockSimpleIcon aria-hidden weight="fill" size={12} className="absolute -right-1.5 -top-1.5 rounded-full bg-panel" />}
                  {one?.id === f.id && !fixed(f) && (['nw', 'ne', 'sw', 'se'] as const).map((h) => <span key={h} data-handle={h} onPointerDown={(e) => dragField(e, f, h)} className={cn('absolute size-3 touch-none rounded-full border-2 border-ring bg-panel after:absolute after:inset-0', h.includes('n') ? '-top-2.5 after:-top-3' : '-bottom-2.5 after:-bottom-3', h.includes('w') ? '-left-2.5 after:-left-3' : '-right-2.5 after:-right-3', h === 'nw' || h === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize')} />)}
                </div>
              );
            })} />
          <div data-ui className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2"><ZoomBar zoom={zoom} setZoom={setZoom} page={page} count={doc.pageCount} go={(n) => goToPage(scroller, n)} /></div>
          {chosen.length > 0 && (
            <div data-ui role="region" aria-label="Field settings" className="absolute inset-x-3 top-3 z-20 max-h-[50%] animate-enter space-y-4 overflow-y-auto rounded-2xl border bg-raised p-4 shadow-lift sm:left-auto sm:w-72 lg:max-h-[85%]">
              <div className="flex items-center justify-between"><p className="text-sm font-medium">{one ? FIELD_LABEL[one.type] : `${chosen.length} fields`}</p><div className="flex"><button className={tool} aria-label="Duplicate" onClick={() => (one?.type === 'RADIO' ? addChoice(one) : paste(chosen))}><CopyIcon size={17} /></button><button className={tool} aria-label="Delete field" disabled={chosen.every(fixed)} onClick={remove}><TrashIcon size={17} /></button></div></div>
              {chosen.some(fixed) && <p className="flex gap-2 text-sm text-muted-foreground"><LockSimpleIcon size={16} className="mt-0.5 shrink-0" />The template keeps this fixed. It cannot be moved or changed here.</p>}
              {one && !fixed(one) && one.type !== 'CHECKBOX' && one.type !== 'RADIO' && covers(one, words[one.page] ?? []) && <p className="flex gap-2 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn"><WarningIcon size={16} className="mt-0.5 shrink-0" />This covers words on the page. Drag it to an empty spot.</p>}
              {!chosen.some(fixed) && <>
              {one && problems.has(one.id) && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-destructive">{problems.get(one.id)}</p>}
              {assign && <div className="space-y-1.5"><Label htmlFor="field-owner">Filled in by</Label><select id="field-owner" value={chosen.every((f) => f.recipientId === chosen[0]!.recipientId) ? (chosen[0]!.recipientId ?? '') : ''} onChange={(e) => { setOwnerId(e.target.value); update(together(), () => ({ recipientId: e.target.value })); }} className="h-10 w-full rounded-lg border bg-panel px-2 text-sm"><option value="" disabled>Several people</option>{assign.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
              {assign && one && !['SIGNATURE', 'INITIALS', 'DATE'].includes(one.type) && <div className="space-y-1.5"><Label htmlFor="field-label">{one.type === 'RADIO' ? 'This choice' : 'Label'}</Label><Input key={one.id} id="field-label" maxLength={60} placeholder={{ TEXT: 'For example: Job title', CHECKBOX: 'For example: I agree to the terms', NUMBER: 'For example: Quantity', DROPDOWN: 'For example: Country', FORMULA: 'For example: Total', ATTACHMENT: 'For example: Copy of your ID' }[one.type as string]} value={one.label} onChange={(e) => update([one.id], () => ({ label: e.target.value }))} /></div>}
              {assign && one && <FieldRules key={`rules-${one.id}`} field={one} fields={fields} set={(o) => options(one, o)} addChoice={() => addChoice(one)} />}
              {assign?.template && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#5c8514]" checked={chosen.every((f) => f.locked)} onChange={(e) => update(together(), () => ({ locked: e.target.checked }))} />Keep fixed when the template is used</label>}
              {assign && !chosen.every((f) => f.type === 'FORMULA') && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#5c8514]" checked={chosen.every((f) => f.required)} onChange={(e) => update(together(), () => ({ required: e.target.checked }))} />Required</label>}
              {!assign && one && isImage(one.type) && <Button variant="outline" size="sm" className="w-full" onClick={() => setSigning({ field: one.id, kind: one.type as 'SIGNATURE' })}>{one.signatureId ? 'Change' : 'Choose'} {FIELD_LABEL[one.type].toLowerCase()}</Button>}
              {!assign && one && (one.type === 'TEXT' || one.type === 'DATE') && <div className="space-y-1.5"><Label htmlFor="field-value">{FIELD_LABEL[one.type]}</Label><Input key={one.id} id="field-value" type={one.type === 'DATE' ? 'date' : 'text'} maxLength={1000} value={one.value ?? ''} onChange={(e) => update([one.id], () => ({ value: e.target.value || null }))} /></div>}
              {one && TEXTUAL.includes(one.type) && <div className="flex items-center justify-between"><Label htmlFor="field-size">Text size</Label><select id="field-size" value={one.fontSize} onChange={(e) => update([one.id], () => ({ fontSize: Number(e.target.value) }))} className="h-9 rounded-lg border bg-panel px-2 text-sm">{[8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48].map((n) => <option key={n}>{n}</option>)}</select></div>}
              {!assign && one?.type === 'CHECKBOX' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#5c8514]" checked={!!one.value} onChange={(e) => update([one.id], () => ({ value: e.target.checked ? 'true' : null }))} />Checked</label>}
              <div className="hidden justify-between sm:flex" role="group" aria-label="Align">{([['left', AlignLeftIcon, 'left'], ['centerX', AlignCenterHorizontalIcon, 'centre'], ['right', AlignRightIcon, 'right'], ['top', AlignTopIcon, 'top'], ['centerY', AlignCenterVerticalIcon, 'middle'], ['bottom', AlignBottomIcon, 'bottom']] as const).map(([s, I, l]) => (
                <button key={s} className={cn(tool, 'size-8')} aria-label={`Align ${l}`} title={`Align ${l}${one ? ' of page' : ''}`} disabled={!one && new Set(chosen.map((f) => f.page)).size > 1} onClick={() => align(s)}><I size={17} /></button>
              ))}</div></>}
            </div>
          )}
        </div>
      </div>
      {ghost && <div className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-md border border-dashed border-ring bg-primary/40 px-5 py-2 text-sm shadow-lift" style={{ left: ghost.x, top: ghost.y }}>{FIELD_LABEL[ghost.type]}</div>}
      <SignatureDialog kind={signing?.kind ?? 'SIGNATURE'} open={!!signing} onOpenChange={(o) => !o && setSigning(null)} onChoose={(s) => {
        const target = signing!; setExtra((x) => [...x, s]); lastUsed.current[s.kind] = s.id; setSigning(null);
        update([target.field], () => ({ signatureId: s.id }));
      }} />
      <Dialog open={sending} onOpenChange={setSending}>
        <DialogContent><DialogTitle>Send to others?</DialogTitle><DialogDescription>Your fields stay in place, but what you entered is cleared, because the people you add will fill them in. You can add yourself as a signer too.</DialogDescription>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setSending(false)}>Keep editing</Button><Button onClick={sendToOthers}>Continue</Button></div></DialogContent>
      </Dialog>
      <Dialog open={confirm} onOpenChange={(o) => !finishing && setConfirm(o)}>
        <DialogContent><DialogTitle>Finish and sign?</DialogTitle><DialogDescription>We will add your {fields.length === 1 ? 'field' : `${fields.length} fields`} to a new PDF. You cannot edit the document after this. Your original file stays as it is.</DialogDescription>
          <label className="flex items-start gap-3 rounded-2xl bg-tile p-4 text-sm"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[#5c8514]" /><span>I agree to sign electronically. My signature here means the same as one written by hand.</span></label>
          <div className="flex justify-end gap-2"><Button variant="outline" disabled={finishing} onClick={() => setConfirm(false)}>Keep editing</Button><Button disabled={finishing || !agreed} onClick={finish}>{finishing ? 'Signing' : 'Finish and sign'}</Button></div></DialogContent>
      </Dialog>
    </div>
  );
}
