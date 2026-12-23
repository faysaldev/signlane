'use client';
import { answerProblem, type AttachmentDto, CONSENT_TEXT, CONSENT_VERSION, declineBody, type FieldInput, formatDateValue, isAnswered, isImageField, type Language, MAX_ATTACHMENT_BYTES, mustAct, reassignBody, resolveFields, type SignatureDto, type SignatureKind, type SignViewDto, witnessBody } from '@/shared';
import { ArrowDownIcon, CheckIcon, PaperclipIcon, DotsThreeIcon, UserSwitchIcon, XCircleIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FIELD_LABEL, FieldContent } from '@/components/editor/field-view';
import { goToPage, PagesView, ZoomBar } from '@/components/editor/pages';
import { SignatureDialogFor, type SignatureSource } from '@/components/editor/signature-dialog';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { BrandLogo } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { PreviewEnd } from '@/components/envelope/preview-end';
import { api, ApiError, cachedBlobUrl, errorMessage, fileBlobUrl, json, uploadFile } from '@/lib/api';
import { useDate, useLang, useT } from '@/lib/lang';
import { hold, unreachable } from '@/lib/offline';
import { Ask } from './ask';
import { AskAi } from './ask-ai';
import { LanguagePicker } from './language-picker';
import { type Answer, useAnswers } from './use-answers';

const NONE: Answer = { value: null, signatureId: null, fileId: null };
type Drawn = Parameters<SignatureSource['create']>[0];
interface Mine { key: string; doc: number; field: FieldInput }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** The page's rules allow pictures from memory, not from a data address, so it is turned into one. */
const localPicture = (base64: string) => URL.createObjectURL(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: base64.startsWith('/9j/') ? 'image/jpeg' : 'image/png' }));
/** Kept on the device only as large as the page needs it. */
async function smaller(base64: string): Promise<string> {
  const url = localPicture(base64);
  try {
    const img = new Image(); img.src = url; await img.decode();
    for (let width = Math.min(900, img.width); ; width = Math.round(width / 2)) {
      const c = document.createElement('canvas'); c.width = width; c.height = Math.max(1, Math.round((img.height * width) / img.width)); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      const small = c.toDataURL('image/png').split(',')[1]!; if (small.length <= 400_000 || width < 100) return small;
    }
  } finally { URL.revokeObjectURL(url); }
}
const isImage = (f: FieldInput) => isImageField(f.type);
const ASK: Partial<Record<FieldInput['type'], [string, string]>> = { SIGNATURE: ['Add your signature here', 'Sign'], INITIALS: ['Add your initials here', 'Add initials'], STAMP: ['Add your stamp here', 'Add stamp'], DRAWING: ['Draw here', 'Draw'] };

export function Desk({ id, view: source, refresh, handBack, setLang, preview }: { id: string; view: SignViewDto; /** The sender looks at it. Nothing reaches the server. */ preview?: (again: boolean) => void; refresh: () => Promise<void>; handBack: (how: 'signed' | 'declined') => void; setLang: (l: Language) => void }) {
  const t = useT(), lang = useLang(), day = useDate(), [agreed, setAgreed] = useState(false), [over, setOver] = useState(false), view = agreed ? { ...source, consented: true } : source;
  const nameOf = (f: FieldInput) => f.label || t(FIELD_LABEL[f.type]);
  /** What the step is called. Radio buttons are one question. */
  const titleOf = (f: FieldInput) => (f.type === 'RADIO' ? f.options.group || t('Choose one') : nameOf(f));
  const env = view.envelope!, { role } = view.recipient;
  const [docAt, setDocAt] = useState(0), doc = view.documents[docAt]!;
  const [url, setUrl] = useState<string>(), [page, setPage] = useState(1), [zoom, setZoom] = useState(1);
  const [active, setActive] = useState<string | null>(null), [asking, setAsking] = useState<SignatureKind | null>(null);
  const [dialog, setDialog] = useState<'decline' | 'reassign' | null>(null), [busy, setBusy] = useState(false);
  const [made, setMade] = useState<SignatureDto[]>([]);
  const scroller = useRef<HTMLDivElement>(null), panel = useRef<HTMLElement>(null);
  const control = () => panel.current?.querySelector<HTMLElement>('#answer, input, button:not(:disabled)');
  const signatures = new Map([...view.signatures, ...made].map((s) => [s.id, s]));
  // Drawn while there was no connection. They go to the server as soon as there is one.
  const [local] = useState(() => new Map<string, Drawn>()), [sentAs] = useState(() => new Map<string, string>()), settling = useRef<Promise<void> | null>(null);
  const { answers, change, state: kept, stop, again, clear } = useAnswers(id, view, !!preview, local);
  const settle = () => (settling.current ??= (async () => {
    for (const [key, body] of local) {
      const s = await api<SignatureDto>(`/sign/${id}/signatures`, json(body)); sentAs.set(key, s.id); local.delete(key);
      setMade((l) => [s, ...l.filter((x) => x.id !== key)]); change(Object.fromEntries(Object.entries(answers).filter(([, a]) => a.signatureId === key).map(([k, a]) => [k, { ...a, signatureId: s.id }])));
    }
  })().finally(() => { settling.current = null; }));
  useEffect(() => { const back = () => void settle().catch(() => {}); window.addEventListener('online', back); return () => window.removeEventListener('online', back); }); // the answers it reads change all the time

  const all = useMemo<Mine[]>(() => view.documents.flatMap((d, i) => [...d.fields].sort((a, b) => a.page - b.page || Math.round(a.yPct - b.yPct) || a.xPct - b.xPct).map((field) => ({ key: `${d.id}:${field.id}`, doc: i, field }))), [view.documents]);
  const given = (m: Mine): Answer => (m.field.type === 'DATE' ? { ...NONE, value: today() } : (answers[m.key] ?? { ...NONE, value: m.field.options.prefill ?? null }));
  // The same rules the server applies: which fields show, and what formulas come to.
  const shown = new Map(view.documents.flatMap((d, i) => {
    const own = new Map(all.filter((m) => m.doc === i).map((m) => [m.field.id, m])), fixed = new Map([...d.filled, ...d.context].map((f) => [f.id, f]));
    const got = resolveFields([...own.values()].map((m) => m.field).concat([...fixed.values()]), (fid) => { const m = own.get(fid); if (m) return given(m); const f = fixed.get(fid); return f && { value: f.value, signatureId: f.signatureId, fileId: f.type === 'ATTACHMENT' && f.value ? f.id : null }; });
    return [...own].map(([fid, m]) => [m.key, got.get(fid)!] as const);
  }));
  const [accepted, setAccepted] = useState<string[]>([]), [seen, setSeen] = useState<string[]>([]), [witness, setWitness] = useState({ name: '', email: '' }), [witnessNote, setWitnessNote] = useState<{ name?: string; email?: string }>({});
  const terms = view.documents.filter((d) => d.mustAccept), unread = terms.find((d) => !accepted.includes(d.id));
  const mine = all.filter((m) => shown.get(m.key)!.visible);
  const answer = (m: Mine): Answer => ({ ...given(m), value: shown.get(m.key)!.value });
  const group = (m: Mine) => (m.field.type === 'RADIO' ? mine.filter((x) => x.doc === m.doc && x.field.type === 'RADIO' && x.field.options.group === m.field.options.group) : [m]);
  const wrong = (m: Mine) => { const v = answer(m).value; return v?.trim() && !isImage(m.field) && m.field.type !== 'ATTACHMENT' ? answerProblem(m.field, v.trim()) : null; };
  const ok = (m: Mine) => group(m).some((x) => isAnswered(x.field, answer(x))) && !wrong(m);
  const automatic = (f: FieldInput) => f.type === 'DATE' || f.type === 'FORMULA' || !!f.options.readOnly;
  const todo = mine.filter((m) => !automatic(m.field) && group(m)[0] === m), missing = todo.filter((m) => (m.field.required ? !ok(m) : !!wrong(m)));
  const now = mine.find((m) => m.key === active) ?? null, [warn, setWarn] = useState('');
  const put = (key: string, a: Partial<Answer>) => { setWarn(''); change({ [key]: { ...NONE, ...a } }); };
  const choose = (m: Mine) => change(Object.fromEntries(group(m).map((g) => [g.key, { ...NONE, value: g === m ? 'true' : null }])));

  useEffect(() => { let on = true; setUrl(undefined); setPage(1); (preview ? fileBlobUrl(doc.id, 'original') : cachedBlobUrl(`sign:${id}:${doc.id}`, async () => (await api<{ url: string }>(`/sign/${id}/documents/${doc.id}/file?kind=original`)).url)).then((u) => on && setUrl(u), (e) => toast.error(t(errorMessage(e)))); return () => { on = false; }; }, [id, doc.id, !!preview]); // eslint-disable-line react-hooks/exhaustive-deps
  // Bring the active field into view, also when its document is still loading.
  useEffect(() => {
    if (!active) return;
    let tries = 0, frame = 0;
    const seek = () => {
      const box = scroller.current, el = box?.querySelector<HTMLElement>(`[data-key="${active}"]`);
      if (box && el) { const r = el.getBoundingClientRect(), b = box.getBoundingClientRect(); return box.scrollTo({ top: box.scrollTop + r.top - b.top - b.height * 0.35, left: box.scrollLeft + r.left - b.left - 24, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
      if (tries++ < 600) frame = requestAnimationFrame(seek);
    };
    frame = requestAnimationFrame(seek);
    return () => cancelAnimationFrame(frame);
  }, [active, url]);

  // Documents to accept come after the fields, one at a time.
  const accepting = view.consented && !now && !missing.length ? unread : undefined, read = (d: { id: string; pages: unknown[] }) => d.pages.length === 1 || seen.includes(d.id);
  useEffect(() => { if (accepting) setDocAt(view.documents.indexOf(accepting)); }, [accepting?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard users continue where the next step is.
  useEffect(() => { if (view.consented && document.activeElement === document.body) control()?.focus({ preventScroll: true }); }, [active, view.consented]);

  // A field pressed while the agreement is still being saved opens right after.
  const early = useRef<Mine | null>(null);
  useEffect(() => { const m = early.current; early.current = null; if (view.consented && m) press(m); }, [view.consented]); // eslint-disable-line react-hooks/exhaustive-deps

  function focus(m: Mine | null) { setWarn(''); setActive(m?.key ?? null); if (m) setDocAt(m.doc); }
  /** The next empty field after this one, then any required one that was skipped. */
  function next(from: string | null, filled?: string) {
    const at = todo.findIndex((m) => m.key === from), empty = (m: Mine) => m.key !== filled && !ok(m);
    focus(todo.slice(at + 1).find(empty) ?? todo.find((m) => (m.field.required || wrong(m)) && empty(m) && m.key !== from) ?? null);
  }
  function press(m: Mine) {
    if (!view.consented) { if (busy) early.current = m; else toast(t('Agree to sign electronically first.')); return; }
    focus(group(m)[0]!);
    if (m.field.type === 'RADIO') choose(m);
    if (m.field.type === 'CHECKBOX') put(m.key, { value: answer(m).value ? null : 'true' });
    if (isImage(m.field)) sign(m, true);
  }
  function sign(m: Mine, choose = false) {
    const kind = m.field.type as SignatureKind, last = todo.map((x) => (x.field.type === kind ? answers[x.key]?.signatureId : null)).find(Boolean);
    if (last && kind !== 'DRAWING' && !(choose && ok(m))) { put(m.key, { signatureId: last }); return next(m.key, m.key); } // one drawing is enough for every place
    setAsking(kind);
  }
  async function attach(m: Mine, file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) return void toast.error(t('This file is over the 20 MB limit.'));
    if (preview) return put(m.key, { value: file.name, fileId: crypto.randomUUID() });
    setBusy(true);
    try { const f = await uploadFile<AttachmentDto>(file, undefined, `/sign/${id}/files`); put(m.key, { value: f.name, fileId: f.id }); } catch (e) { toast.error(t(errorMessage(e))); }
    setBusy(false);
  }
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try { await fn(); await refresh(); } catch (e) { toast.error(t(errorMessage(e))); if (e instanceof ApiError && [401, 409, 410].includes(e.status)) await refresh(); }
    setBusy(false);
  }
  const consent = () => preview ? setAgreed(true) : run(() => api(`/sign/${id}/consent`, json({ accepted: true, version: CONSENT_VERSION, language: lang })));
  const finish = () => {
    if (view.witness.needed) {
      const w = witnessBody.safeParse(witness);
      if (!w.success) { const note: typeof witnessNote = {}; for (const i of w.error.issues) note[i.path[0] as 'name'] ??= t(i.message); setWitnessNote(note); return; }
    }
    if (preview) return setOver(true);
    return run(submit);
  };
  const submit = async () => {
    const values = mine.filter((m) => (m.field.type === 'DATE' || !automatic(m.field)) && isAnswered(m.field, answer(m)) && !wrong(m)).map((m) => { const a = answer(m); return { documentId: view.documents[m.doc]!.id, fieldId: m.field.id, ...a, value: a.fileId ? null : a.value }; });
    await stop();
    const final = () => ({ values: values.map((v) => ({ ...v, signatureId: v.signatureId && (sentAs.get(v.signatureId) ?? v.signatureId) })), accepted, witness: view.witness.needed ? witness : null });
    try { await settle(); await api(`/sign/${id}/complete`, json(final())); }
    catch (e) {
      // Without a connection the finished answers wait on this device. The server still makes the final PDF.
      if (!unreachable(e) || view.recipient.inPerson || window.parent !== window) { again(); throw e; }
      const body = final(), used = new Set(body.values.map((v) => v.signatureId));
      try { await hold({ id, title: env.title, sender: env.sender, body: { ...body, submissionId: crypto.randomUUID(), signedAt: new Date().toISOString(), images: await Promise.all([...local].filter(([k]) => used.has(k)).map(async ([k, d]) => ({ ...d, id: k, image: await smaller(d.image) }))) } }); }
      catch { again(); throw new ApiError(0, 'NOT_KEPT', 'This device cannot keep your answers. Finish when you are connected.'); }
      return;
    }
    clear();
    if (view.recipient.inPerson) handBack('signed');
  };
  const doneCount = todo.filter(ok).length + accepted.length, total = todo.length + terms.length;
  const accept = (d: NonNullable<typeof unread>) => <div key={d.id} className="flex animate-enter flex-wrap items-center justify-between gap-3">{read(d) ? <label className="flex min-h-11 min-w-0 items-center gap-3 break-words text-sm"><input type="checkbox" checked={false} onChange={() => setAccepted([...accepted, d.id])} className="size-5 shrink-0 accent-[#5c8514]" />{t('I have read and accept {name}', { name: d.name })}</label>
    : <><p className="min-w-0 flex-1 basis-48 break-words text-sm">{t('Read {name} to the last page, then accept it.', { name: d.name })}</p><Button className="h-11" onClick={() => { const box = scroller.current; box?.scrollBy({ top: box.clientHeight * 0.8, behavior: 'smooth' }); }}><ArrowDownIcon />{t('Next part')}</Button></>}</div>;
  if (preview && over) return <PreviewEnd again={() => preview(true)} close={() => preview(false)} />;
  const Outer = preview ? 'div' : 'main';
  return (
    <Outer id={preview ? undefined : 'main'} className={cn('flex flex-col bg-frame', preview ? 'h-full' : 'h-dvh')}>
      {!preview && <title>{env.title}</title>}
      <header className="flex items-center gap-3 border-b bg-panel px-3 py-2.5 sm:px-5">
        <BrandLogo brand={view.brand} small />
        <div className="min-w-0 flex-1"><h1 className="truncate text-base">{env.title}</h1><p className="truncate text-xs text-muted-foreground">{view.recipient.inPerson ? t('Signing as {name}', { name: view.recipient.name }) : t('From {sender}', { sender: env.sender })}{env.expiresAt && ` · ${t('until {date}', { date: day(env.expiresAt) })}`}</p></div>
        {view.ai && <AskAi id={id} sender={env.sender} doc={doc} show={(n) => setTimeout(() => goToPage(scroller, n), 250)} />}
        {!preview && !view.recipient.inPerson && <Ask id={id} sender={env.sender} doc={doc} page={page} />}
        {!preview && <LanguagePicker set={setLang} />}
        {!preview && mustAct(role) && <DropdownMenu><DropdownMenuTrigger aria-label={t('More actions')} className="rounded-lg p-2.5 hover:bg-segment"><DotsThreeIcon size={20} weight="bold" /></DropdownMenuTrigger><DropdownMenuContent align="end">{!view.recipient.inPerson && <DropdownMenuItem onSelect={() => setDialog('reassign')}><UserSwitchIcon />{t('Ask someone else')}</DropdownMenuItem>}<DropdownMenuItem variant="destructive" onSelect={() => setDialog('decline')}><XCircleIcon />{t('Decline')}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
      </header>
      {view.test && <p className="bg-warn-soft px-4 py-1.5 text-center text-sm text-warn">{t('This is a test. It has no legal effect.')}</p>}
      {view.documents.length > 1 && <div role="group" aria-label={t('Documents')} className="flex gap-1 overflow-x-auto border-b bg-panel p-2 sm:px-5">{view.documents.map((d, i) => <button key={d.id} aria-pressed={i === docAt} onClick={() => { setActive(null); setDocAt(i); }} className={cn('flex h-9 max-w-52 shrink-0 items-center gap-2 rounded-lg px-3 text-sm', i === docAt ? 'bg-segment font-medium' : 'text-menu hover:bg-tile')}><span className="truncate">{d.name}</span>{(d.mustAccept || mine.some((m) => m.doc === i && m.field.required)) && !missing.some((m) => m.doc === i) && (!d.mustAccept || accepted.includes(d.id)) && <CheckIcon size={13} weight="bold" className="shrink-0 text-good" aria-label={t('Done')} />}</button>)}</div>}
      {env.message && <details className="border-b bg-panel px-4 py-2 text-sm sm:px-6" open={!view.consented || undefined}><summary className="cursor-pointer rounded text-menu">{t('Message from {sender}', { sender: env.sender })}</summary><p className="max-h-32 overflow-y-auto whitespace-pre-line pt-1">{env.message}</p></details>}
      {view.witness.of && <p className="border-b bg-tile px-4 py-2 text-center text-sm sm:px-6">{t('You are the witness of {name}. Sign only if you saw them sign.', { name: view.witness.of })}</p>}
      <div className="relative flex min-h-0 flex-1">
        {url ? <PagesView key={doc.id} url={url} pages={doc.pages} zoom={zoom} onPage={(n) => { setPage(n); if (n === doc.pages.length) setSeen((x) => (x.includes(doc.id) ? x : [...x, doc.id])); }} scroller={scroller} text overlay={(n, size) => <>
          {doc.filled.filter((f) => f.page === n).map((f) => <div key={f.id} className="absolute" role="img" aria-label={`${nameOf(f)}: ${isImage(f) ? t('signed') : f.type === 'DATE' ? formatDateValue(f.value!) : f.type === 'CHECKBOX' || f.type === 'RADIO' ? t('chosen') : f.value}`} style={{ left: `${f.xPct}%`, top: `${f.yPct}%`, width: `${f.wPct}%`, height: `${f.hPct}%` }}><FieldContent field={f} width={(f.wPct / 100) * size.width} height={(f.hPct / 100) * size.height} signature={f.signatureId ? signatures.get(f.signatureId) : undefined} /></div>)}
          {mine.filter((m) => m.doc === docAt && m.field.page === n).map((m) => {
            const f = m.field, a = answer(m), done = ok(m) || automatic(f), on = !!now && group(now).includes(m), first = group(m)[0] === m;
            return (
              <button key={f.id} data-key={m.key} data-field={f.type} onClick={() => press(m)} disabled={automatic(f)} aria-pressed={f.type === 'RADIO' || f.type === 'CHECKBOX' ? a.value === 'true' : undefined} aria-label={`${f.type === 'RADIO' ? `${titleOf(f)}: ` : ''}${nameOf(f)}, ${t(done ? 'filled in' : f.required ? 'required' : 'optional')}`}
                className={cn('group/field absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center outline-none', on && 'z-10')}
                // Small fields get a larger area to press; the part people see keeps its exact size.
                style={{ left: `${f.xPct + f.wPct / 2}%`, top: `${f.yPct + f.hPct / 2}%`, width: `max(24px, ${f.wPct}cqw)`, height: `max(24px, ${f.hPct}cqh)` }}>
                <span className={cn('relative block shrink-0 rounded-[3px] outline-2 outline-offset-1 transition-[background-color,box-shadow] duration-200 group-focus-visible/field:ring-4 group-focus-visible/field:ring-ring/50', on ? 'shadow-lift outline-ring' : done ? 'outline-transparent' : 'outline-dashed outline-ring', !done && (f.required ? 'bg-primary/45' : 'bg-primary/20'))} style={{ width: `${f.wPct}cqw`, height: `${f.hPct}cqh` }}>
                {on && first && !done && <span className="absolute bottom-full left-0 mb-1.5 animate-enter whitespace-nowrap rounded-md bg-foreground px-2 py-0.5 text-xs text-background">{f.type === 'SIGNATURE' || f.type === 'INITIALS' ? t('Sign here') : titleOf(f)}</span>}
                <FieldContent field={{ ...f, ...a }} width={(f.wPct / 100) * size.width} height={(f.hPct / 100) * size.height} signature={a.signatureId ? signatures.get(a.signatureId) : undefined} hint={automatic(f) ? '' : nameOf(f)} /></span>
              </button>
            );
          })}</>} /> : <div className="flex-1 animate-pulse bg-segment" aria-label={t('Loading')} />}
        <div className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2"><ZoomBar zoom={zoom} setZoom={setZoom} page={page} count={doc.pages.length} go={(n) => goToPage(scroller, n)} /></div>
      </div>
      <section ref={panel} aria-label={t('Your next step')} className="border-t bg-raised px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 shadow-lift sm:px-6">
        <div className="mx-auto max-w-3xl">
          {!mustAct(role) ? <p className="text-center text-sm text-muted-foreground">{t('You received this to read. There is nothing for you to sign.')}</p>
            : !view.consented ? <Consent busy={busy} agree={consent} />
            : role === 'APPROVER' && accepting ? accept(accepting)
            : role === 'APPROVER' ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm">{t(view.documents.length > 1 ? 'Read the documents, then approve or decline.' : 'Read the document, then approve or decline.')}</p><div className="flex gap-2"><Button variant="outline" disabled={!!preview} onClick={() => setDialog('decline')}>{t('Decline')}</Button><Button disabled={busy} onClick={finish}><CheckIcon />{t(busy ? 'One moment' : 'Approve')}</Button></div></div>
            : <div className="space-y-3">
              <div className="flex items-center gap-3 text-xs text-muted-foreground"><div role="progressbar" aria-label={t('Fields done')} aria-valuemin={0} aria-valuemax={total} aria-valuenow={doneCount} className="h-1.5 flex-1 overflow-hidden rounded-full bg-segment"><div className="h-full origin-left rounded-full bg-primary transition-transform duration-500 ease-enter" style={{ transform: `scaleX(${total ? doneCount / total : 1})` }} /></div><span className="tabular-nums">{t('{done} of {total}', { done: doneCount, total })}</span></div>
              {now ? <form key={now.key} noValidate onSubmit={(e) => { e.preventDefault(); const w = wrong(now); if (w) return setWarn(w); next(now.key); }} className="flex animate-enter flex-wrap items-end gap-3">
                <div className="min-w-0 flex-1 basis-48">{now.field.type === 'TEXT' || now.field.type === 'NUMBER' || now.field.type === 'DROPDOWN' ? <><label htmlFor="answer" className="mb-1.5 block text-sm font-medium">{nameOf(now.field)}{!now.field.required && <span className="font-normal text-muted-foreground"> {t('(optional)')}</span>}</label>
                    {now.field.type === 'DROPDOWN' ? <select id="answer" autoFocus value={given(now).value ?? ''} onChange={(e) => put(now.key, { value: e.target.value || null })} className="h-11 w-full rounded-lg border border-input bg-panel px-2.5 text-base shadow-xs"><option value="">{t('Choose an option')}</option>{now.field.options.choices?.map((c) => <option key={c}>{c}</option>)}</select>
                      : <Input id="answer" autoFocus autoComplete="off" inputMode={now.field.type === 'NUMBER' ? 'decimal' : now.field.options.format === 'EMAIL' ? 'email' : now.field.options.format === 'PHONE' ? 'tel' : undefined} maxLength={now.field.options.maxLength ?? 1000} aria-invalid={!!warn} aria-describedby={warn ? 'answer-note' : undefined} value={given(now).value ?? ''} onChange={(e) => put(now.key, { value: e.target.value })} className="text-base md:text-base" />}
                    {warn && <p id="answer-note" role="alert" className="mt-1.5 text-sm text-destructive">{t(warn)}</p>}</>
                  : now.field.type === 'RADIO' ? <fieldset><legend className="mb-1 text-sm font-medium">{titleOf(now.field)}{!now.field.required && <span className="font-normal text-muted-foreground"> {t('(optional)')}</span>}</legend><div className="flex max-h-40 flex-wrap gap-x-5 overflow-y-auto">{group(now).map((g) => <label key={g.key} className="flex min-h-9 items-center gap-2 text-sm"><input type="radio" name={now.key} checked={answer(g).value === 'true'} onChange={() => choose(g)} className="size-5 accent-[#5c8514]" />{nameOf(g.field)}</label>)}</div></fieldset>
                  : now.field.type === 'ATTACHMENT' ? <div className="flex min-h-11 flex-wrap items-center gap-3 text-sm"><span className="min-w-0 break-words"><span className="font-medium">{nameOf(now.field)}</span>{!now.field.required && <span className="text-muted-foreground"> {t('(optional)')}</span>}<span className="block text-xs text-muted-foreground">{answer(now).value ?? t('PDF or picture, up to 20 MB')}</span></span><label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border bg-panel px-4 font-medium shadow-xs focus-within:ring-[3px] focus-within:ring-ring/50 hover:bg-accent"><PaperclipIcon />{t(busy ? 'Adding' : answer(now).fileId ? 'Change file' : 'Choose a file')}<input type="file" disabled={busy} accept="application/pdf,image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { void attach(now, e.target.files?.[0]); e.target.value = ''; }} /></label></div>
                  : now.field.type === 'CHECKBOX' ? <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={ok(now)} onChange={(e) => put(now.key, { value: e.target.checked ? 'true' : null })} className="size-5 accent-[#5c8514]" /><span>{now.field.label || t('Tick this box')}{!now.field.required && <span className="text-muted-foreground"> {t('(optional)')}</span>}</span></label>
                  : <p className="flex min-h-11 items-center text-sm">{ok(now) ? t('{field} added', { field: nameOf(now.field) }) : t(ASK[now.field.type]![0])}{!now.field.required && ` ${t('(optional)')}`}</p>}</div>
                {isImage(now.field) && <Button type="button" variant={ok(now) ? 'outline' : 'default'} className="h-11" onClick={() => sign(now, true)}>{t(ok(now) ? 'Change' : ASK[now.field.type]![1])}</Button>}
                {(!isImage(now.field) || ok(now) || !now.field.required) && <Button type="submit" className="h-11" disabled={busy || (now.field.required && !ok(now) && !wrong(now))}>{t(missing.some((m) => m !== now) ? 'Next' : 'Done')}</Button>}
              </form>
                : missing.length ? <div className="flex items-center justify-between gap-3"><p className="text-sm">{doneCount ? t('{count} required left', { count: missing.length }) : t('We will take you to each field.')}</p><Button className="h-11" onClick={() => next(null)}><ArrowDownIcon />{t(doneCount ? 'Next field' : 'Start')}</Button></div>
                : accepting ? accept(accepting)
                : view.witness.needed ? <form noValidate onSubmit={(e) => { e.preventDefault(); void finish(); }} className="animate-enter space-y-3"><div><h2 className="text-base">{t('Who is your witness?')}</h2><p className="text-sm text-muted-foreground">{t('They sign after you. Choose someone who sees you sign and has no part in this agreement.')}</p></div>
                  <div className="flex flex-wrap items-start gap-3">{([['name', 'Name of your witness'], ['email', 'Email of your witness']] as const).map(([f, label]) => <div key={f} className="min-w-0 flex-1 basis-40"><Input aria-label={t(label)} placeholder={t(label)} type={f === 'email' ? 'email' : 'text'} autoComplete="off" value={witness[f]} aria-invalid={!!witnessNote[f]} aria-describedby={witnessNote[f] ? `witness-${f}` : undefined} onChange={(e) => { setWitness({ ...witness, [f]: e.target.value }); setWitnessNote({}); }} className="h-11 text-base md:text-base" />{witnessNote[f] && <p id={`witness-${f}`} role="alert" className="mt-1.5 text-sm text-destructive">{witnessNote[f]}</p>}</div>)}
                    <Button type="submit" size="lg" disabled={busy}>{t(busy ? 'Signing' : 'Finish and sign')}</Button></div></form>
                : <div className="flex animate-enter flex-wrap items-center justify-between gap-3"><p className="text-sm">{view.documents.length > 1 ? t('Everything is filled in. Finish to sign all {count} documents.', { count: view.documents.length }) : t('Everything is filled in. Finish to sign this document.')}</p><Button size="lg" disabled={busy} onClick={finish}>{t(busy ? 'Signing' : 'Finish and sign')}</Button></div>}
              {!view.recipient.inPerson && <p role="status" className={cn('min-h-4 text-xs', kept === 'failed' ? 'text-destructive' : 'text-muted-foreground')}>{kept === 'saved' ? t('Saved. You can finish later from the link in your email.') : kept === 'failed' ? t('Not saved yet. We keep trying.') : ''}</p>}
            </div>}
        </div>
      </section>
      <SignatureDialogFor kind={asking ?? 'SIGNATURE'} open={!!asking} focusAfter={control} onOpenChange={(o) => !o && setAsking(null)} source={{ name: view.recipient.name, saved: [...made, ...view.saved], note: 'It is used for this request only.', create: async (body) => {
        const here = (): SignatureDto => ({ id: crypto.randomUUID(), kind: body.kind, method: body.method, url: localPicture(body.image), width: 0, height: 0, createdAt: new Date().toISOString() });
        if (preview) return here();
        try { return await api(`/sign/${id}/signatures`, json(body)); } catch (e) { if (!unreachable(e) || view.recipient.inPerson || window.parent !== window) throw e; const s = here(); local.set(s.id, body); return s; }
      } }} onChoose={async (s) => {
        try {
          // A signature from the person's own account is copied into this request first.
          const mineNow = view.saved.some((x) => x.id === s.id) ? await api<SignatureDto>(`/sign/${id}/signatures`, json({ kind: s.kind, savedId: s.id })) : s;
          setMade((all) => (all.some((x) => x.id === mineNow.id) ? all : [mineNow, ...all]));
          setAsking(null);
          if (now) { put(now.key, { signatureId: mineNow.id }); next(now.key, now.key); }
        } catch (e) { toast.error(t(errorMessage(e))); }
      }} />
      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}><DialogContent>{dialog === 'decline' ? <Decline id={id} sender={env.sender} done={async () => { if (view.recipient.inPerson) handBack('declined'); await refresh(); }} /> : dialog === 'reassign' ? <Reassign id={id} sender={env.sender} done={refresh} /> : null}</DialogContent></Dialog>
    </Outer>
  );
}
function Consent({ busy, agree }: { busy: boolean; agree: () => void }) {
  const [yes, setYes] = useState(false), t = useT();
  return (
    <div className="space-y-3">
      <h2 className="text-base">{t('Before you sign')}</h2>
      <div tabIndex={0} role="region" aria-label={t('Terms for signing electronically')} className="max-h-28 space-y-2 overflow-y-auto rounded-xl bg-tile p-3 text-sm text-menu">{CONSENT_TEXT.map((x) => <p key={x}>{t(x)}</p>)}</div>
      <div className="flex flex-wrap items-center justify-between gap-3"><label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={yes} onChange={(e) => setYes(e.target.checked)} className="size-5 shrink-0 accent-[#5c8514]" />{t('I agree to sign electronically')}</label><Button className="h-11" disabled={!yes || busy} onClick={agree}>{t(busy ? 'One moment' : 'Continue')}</Button></div>
    </div>
  );
}
function Decline({ id, sender, done }: { id: string; sender: string; done: () => Promise<void> }) {
  const t = useT(), f = useZodForm(declineBody, async (body) => { await api(`/sign/${id}/decline`, json(body)); await done(); });
  return <><DialogTitle>{t('Decline?')}</DialogTitle><DialogDescription>{t('This stops the request for everyone. {sender} sees your reason.', { sender })}</DialogDescription><form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Reason" name="reason" maxLength={500} error={f.errors.reason} /><SubmitButton busy={f.busy}>Decline</SubmitButton></form></>;
}
function Reassign({ id, sender, done }: { id: string; sender: string; done: () => Promise<void> }) {
  const t = useT(), f = useZodForm(reassignBody, async (body) => { await api(`/sign/${id}/reassign`, json(body)); toast(t('We emailed {name}.', { name: body.name })); await done(); });
  return <><DialogTitle>{t('Ask someone else')}</DialogTitle><DialogDescription>{t('They take your place and your link stops working. We tell {sender}.', { sender })}</DialogDescription><form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem><FormField label="Their name" name="name" error={f.errors.name} /><FormField label="Their email" name="email" type="email" error={f.errors.email} /><FormField label="Reason (optional)" name="reason" maxLength={500} error={f.errors.reason} /><SubmitButton busy={f.busy}>Pass it on</SubmitButton></form></>;
}
