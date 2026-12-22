'use client';
import { answerProblem, type AttachmentDto, CONSENT_TEXT, CONSENT_VERSION, declineBody, type FieldInput, formatDateValue, isAnswered, isImageField, type Language, MAX_ATTACHMENT_BYTES, mustAct, reassignBody, resolveFields, type SignatureDto, type SignatureKind, type SignViewDto } from '@/shared';
import { ArrowDownIcon, CheckIcon, PaperclipIcon, DotsThreeIcon, UserSwitchIcon, XCircleIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FIELD_LABEL, FieldContent } from '@/components/editor/field-view';
import { goToPage, PagesView, ZoomBar } from '@/components/editor/pages';
import { SignatureDialogFor } from '@/components/editor/signature-dialog';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { BrandLogo } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { api, ApiError, cachedBlobUrl, errorMessage, json, uploadFile } from '@/lib/api';
import { useDate, useLang, useT } from '@/lib/lang';
import { LanguagePicker } from './language-picker';

interface Answer { value: string | null; signatureId: string | null; fileId: string | null }
const NONE: Answer = { value: null, signatureId: null, fileId: null };
interface Mine { key: string; doc: number; field: FieldInput }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const isImage = (f: FieldInput) => isImageField(f.type);
const ASK: Partial<Record<FieldInput['type'], [string, string]>> = { SIGNATURE: ['Add your signature here', 'Sign'], INITIALS: ['Add your initials here', 'Add initials'], STAMP: ['Add your stamp here', 'Add stamp'], DRAWING: ['Draw here', 'Draw'] };

export function Desk({ id, view, refresh, handBack, setLang }: { id: string; view: SignViewDto; refresh: () => Promise<void>; handBack: (how: 'signed' | 'declined') => void; setLang: (l: Language) => void }) {
  const t = useT(), lang = useLang(), day = useDate();
  const nameOf = (f: FieldInput) => f.label || t(FIELD_LABEL[f.type]);
  /** What the step is called. Radio buttons are one question. */
  const titleOf = (f: FieldInput) => (f.type === 'RADIO' ? f.options.group || t('Choose one') : nameOf(f));
  const env = view.envelope!, { role } = view.recipient, store = `sign:${id}`;
  const [docAt, setDocAt] = useState(0), doc = view.documents[docAt]!;
  const [url, setUrl] = useState<string>(), [page, setPage] = useState(1), [zoom, setZoom] = useState(1);
  const [active, setActive] = useState<string | null>(null), [asking, setAsking] = useState<SignatureKind | null>(null);
  const [dialog, setDialog] = useState<'decline' | 'reassign' | null>(null), [busy, setBusy] = useState(false);
  const [made, setMade] = useState<SignatureDto[]>([]);
  const scroller = useRef<HTMLDivElement>(null), panel = useRef<HTMLElement>(null);
  const control = () => panel.current?.querySelector<HTMLElement>('#answer, input, button:not(:disabled)');
  const signatures = new Map([...view.signatures, ...made].map((s) => [s.id, s]));
  // Answers stay in this browser tab until the person finishes. The server only stores them all at once.
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => {
    try { const known = new Set([...view.signatures, ...view.files].map((s) => s.id)); return Object.fromEntries(Object.entries(JSON.parse(sessionStorage.getItem(store) ?? '{}') as Record<string, Answer>).filter(([, a]) => (!a.signatureId || known.has(a.signatureId)) && (!a.fileId || known.has(a.fileId)))); } catch { return {}; }
  });
  useEffect(() => { try { sessionStorage.setItem(store, JSON.stringify(answers)); } catch { /* storage can be switched off */ } }, [answers, store]);

  const all = useMemo<Mine[]>(() => view.documents.flatMap((d, i) => [...d.fields].sort((a, b) => a.page - b.page || Math.round(a.yPct - b.yPct) || a.xPct - b.xPct).map((field) => ({ key: `${d.id}:${field.id}`, doc: i, field }))), [view.documents]);
  const given = (m: Mine): Answer => (m.field.type === 'DATE' ? { ...NONE, value: today() } : (answers[m.key] ?? { ...NONE, value: m.field.options.prefill ?? null }));
  // The same rules the server applies: which fields show, and what formulas come to.
  const shown = new Map(view.documents.flatMap((d, i) => {
    const own = new Map(all.filter((m) => m.doc === i).map((m) => [m.field.id, m])), fixed = new Map([...d.filled, ...d.context].map((f) => [f.id, f]));
    const got = resolveFields([...own.values()].map((m) => m.field).concat([...fixed.values()]), (fid) => { const m = own.get(fid); if (m) return given(m); const f = fixed.get(fid); return f && { value: f.value, signatureId: f.signatureId, fileId: f.type === 'ATTACHMENT' && f.value ? f.id : null }; });
    return [...own].map(([fid, m]) => [m.key, got.get(fid)!] as const);
  }));
  const mine = all.filter((m) => shown.get(m.key)!.visible);
  const answer = (m: Mine): Answer => ({ ...given(m), value: shown.get(m.key)!.value });
  const group = (m: Mine) => (m.field.type === 'RADIO' ? mine.filter((x) => x.doc === m.doc && x.field.type === 'RADIO' && x.field.options.group === m.field.options.group) : [m]);
  const wrong = (m: Mine) => { const v = answer(m).value; return v?.trim() && !isImage(m.field) && m.field.type !== 'ATTACHMENT' ? answerProblem(m.field, v.trim()) : null; };
  const ok = (m: Mine) => group(m).some((x) => isAnswered(x.field, answer(x))) && !wrong(m);
  const automatic = (f: FieldInput) => f.type === 'DATE' || f.type === 'FORMULA' || !!f.options.readOnly;
  const todo = mine.filter((m) => !automatic(m.field) && group(m)[0] === m), missing = todo.filter((m) => (m.field.required ? !ok(m) : !!wrong(m)));
  const now = mine.find((m) => m.key === active) ?? null, [warn, setWarn] = useState('');
  const put = (key: string, a: Partial<Answer>) => { setWarn(''); setAnswers((x) => ({ ...x, [key]: { ...NONE, ...a } })); };
  const choose = (m: Mine) => setAnswers((x) => ({ ...x, ...Object.fromEntries(group(m).map((g) => [g.key, { ...NONE, value: g === m ? 'true' : null }])) }));

  useEffect(() => { let on = true; setUrl(undefined); setPage(1); cachedBlobUrl(`sign:${id}:${doc.id}`, async () => (await api<{ url: string }>(`/sign/${id}/documents/${doc.id}/file?kind=original`)).url).then((u) => on && setUrl(u), (e) => toast.error(t(errorMessage(e)))); return () => { on = false; }; }, [id, doc.id]);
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
    setBusy(true);
    try { const f = await uploadFile<AttachmentDto>(file, undefined, `/sign/${id}/files`); put(m.key, { value: f.name, fileId: f.id }); } catch (e) { toast.error(t(errorMessage(e))); }
    setBusy(false);
  }
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try { await fn(); await refresh(); } catch (e) { toast.error(t(errorMessage(e))); if (e instanceof ApiError && [401, 409, 410].includes(e.status)) await refresh(); }
    setBusy(false);
  }
  const consent = () => run(() => api(`/sign/${id}/consent`, json({ accepted: true, version: CONSENT_VERSION, language: lang })));
  const finish = () => run(async () => {
    const values = mine.filter((m) => (m.field.type === 'DATE' || !automatic(m.field)) && isAnswered(m.field, answer(m)) && !wrong(m)).map((m) => { const a = answer(m); return { documentId: view.documents[m.doc]!.id, fieldId: m.field.id, ...a, value: a.fileId ? null : a.value }; });
    await api(`/sign/${id}/complete`, json({ values }));
    sessionStorage.removeItem(store);
    if (view.recipient.inPerson) handBack('signed');
  });
  const doneCount = todo.filter(ok).length;
  return (
    <main id="main" className="flex h-dvh flex-col bg-frame">
      <title>{env.title}</title>
      <header className="flex items-center gap-3 border-b bg-white px-3 py-2.5 sm:px-5">
        <BrandLogo brand={view.brand} small />
        <div className="min-w-0 flex-1"><h1 className="truncate text-base">{env.title}</h1><p className="truncate text-xs text-muted-foreground">{view.recipient.inPerson ? t('Signing as {name}', { name: view.recipient.name }) : t('From {sender}', { sender: env.sender })}{env.expiresAt && ` · ${t('until {date}', { date: day(env.expiresAt) })}`}</p></div>
        <LanguagePicker set={setLang} />
        {mustAct(role) && <DropdownMenu><DropdownMenuTrigger aria-label={t('More actions')} className="rounded-lg p-2.5 hover:bg-segment"><DotsThreeIcon size={20} weight="bold" /></DropdownMenuTrigger><DropdownMenuContent align="end">{!view.recipient.inPerson && <DropdownMenuItem onSelect={() => setDialog('reassign')}><UserSwitchIcon />{t('Ask someone else')}</DropdownMenuItem>}<DropdownMenuItem variant="destructive" onSelect={() => setDialog('decline')}><XCircleIcon />{t('Decline')}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
      </header>
      {view.test && <p className="bg-[#FFF3D6] px-4 py-1.5 text-center text-sm text-[#5c4200]">{t('This is a test. It has no legal effect.')}</p>}
      {view.documents.length > 1 && <div role="group" aria-label={t('Documents')} className="flex gap-1 overflow-x-auto border-b bg-white p-2 sm:px-5">{view.documents.map((d, i) => <button key={d.id} aria-pressed={i === docAt} onClick={() => { setActive(null); setDocAt(i); }} className={cn('flex h-9 max-w-52 shrink-0 items-center gap-2 rounded-lg px-3 text-sm', i === docAt ? 'bg-segment font-medium' : 'text-menu hover:bg-tile')}><span className="truncate">{d.name}</span>{mine.some((m) => m.doc === i && m.field.required) && !missing.some((m) => m.doc === i) && <CheckIcon size={13} weight="bold" className="shrink-0 text-[#1a7a3c]" aria-label={t('Done')} />}</button>)}</div>}
      {env.message && <details className="border-b bg-white px-4 py-2 text-sm sm:px-6" open={!view.consented || undefined}><summary className="cursor-pointer rounded text-menu">{t('Message from {sender}', { sender: env.sender })}</summary><p className="max-h-32 overflow-y-auto whitespace-pre-line pt-1">{env.message}</p></details>}
      <div className="relative flex min-h-0 flex-1">
        {url ? <PagesView key={doc.id} url={url} pages={doc.pages} zoom={zoom} onPage={setPage} scroller={scroller} text overlay={(n, size) => <>
          {doc.filled.filter((f) => f.page === n).map((f) => <div key={f.id} className="absolute" role="img" aria-label={`${nameOf(f)}: ${isImage(f) ? t('signed') : f.type === 'DATE' ? formatDateValue(f.value!) : f.type === 'CHECKBOX' || f.type === 'RADIO' ? t('chosen') : f.value}`} style={{ left: `${f.xPct}%`, top: `${f.yPct}%`, width: `${f.wPct}%`, height: `${f.hPct}%` }}><FieldContent field={f} width={(f.wPct / 100) * size.width} height={(f.hPct / 100) * size.height} signature={f.signatureId ? signatures.get(f.signatureId) : undefined} /></div>)}
          {mine.filter((m) => m.doc === docAt && m.field.page === n).map((m) => {
            const f = m.field, a = answer(m), done = ok(m) || automatic(f), on = !!now && group(now).includes(m), first = group(m)[0] === m;
            return (
              <button key={f.id} data-key={m.key} data-field={f.type} onClick={() => press(m)} disabled={automatic(f)} aria-pressed={f.type === 'RADIO' || f.type === 'CHECKBOX' ? a.value === 'true' : undefined} aria-label={`${f.type === 'RADIO' ? `${titleOf(f)}: ` : ''}${nameOf(f)}, ${t(done ? 'filled in' : f.required ? 'required' : 'optional')}`}
                className={cn('group/field absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center outline-none', on && 'z-10')}
                // Small fields get a larger area to press; the part people see keeps its exact size.
                style={{ left: `${f.xPct + f.wPct / 2}%`, top: `${f.yPct + f.hPct / 2}%`, width: `max(24px, ${f.wPct}cqw)`, height: `max(24px, ${f.hPct}cqh)` }}>
                <span className={cn('relative block shrink-0 rounded-[3px] outline-2 outline-offset-1 transition-[background-color,box-shadow] duration-200 group-focus-visible/field:ring-4 group-focus-visible/field:ring-ring/50', on ? 'shadow-lift outline-ring' : done ? 'outline-transparent' : 'outline-dashed outline-ring', !done && (f.required ? 'bg-primary/45' : 'bg-primary/20'))} style={{ width: `${f.wPct}cqw`, height: `${f.hPct}cqh` }}>
                {on && first && !done && <span className="absolute bottom-full left-0 mb-1.5 animate-enter whitespace-nowrap rounded-md bg-foreground px-2 py-0.5 text-xs text-white">{f.type === 'SIGNATURE' || f.type === 'INITIALS' ? t('Sign here') : titleOf(f)}</span>}
                <FieldContent field={{ ...f, ...a }} width={(f.wPct / 100) * size.width} height={(f.hPct / 100) * size.height} signature={a.signatureId ? signatures.get(a.signatureId) : undefined} hint={automatic(f) ? '' : nameOf(f)} /></span>
              </button>
            );
          })}</>} /> : <div className="flex-1 animate-pulse bg-segment" aria-label={t('Loading')} />}
        <div className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2"><ZoomBar zoom={zoom} setZoom={setZoom} page={page} count={doc.pages.length} go={(n) => goToPage(scroller, n)} /></div>
      </div>
      <section ref={panel} aria-label={t('Your next step')} className="border-t bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 shadow-lift sm:px-6">
        <div className="mx-auto max-w-3xl">
          {!mustAct(role) ? <p className="text-center text-sm text-muted-foreground">{t('You received this to read. There is nothing for you to sign.')}</p>
            : !view.consented ? <Consent busy={busy} agree={consent} />
            : role === 'APPROVER' ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm">{t(view.documents.length > 1 ? 'Read the documents, then approve or decline.' : 'Read the document, then approve or decline.')}</p><div className="flex gap-2"><Button variant="outline" onClick={() => setDialog('decline')}>{t('Decline')}</Button><Button disabled={busy} onClick={finish}><CheckIcon />{t(busy ? 'One moment' : 'Approve')}</Button></div></div>
            : <div className="space-y-3">
              <div className="flex items-center gap-3 text-xs text-muted-foreground"><div role="progressbar" aria-label={t('Fields done')} aria-valuemin={0} aria-valuemax={todo.length} aria-valuenow={doneCount} className="h-1.5 flex-1 overflow-hidden rounded-full bg-segment"><div className="h-full origin-left rounded-full bg-primary transition-transform duration-500 ease-enter" style={{ transform: `scaleX(${todo.length ? doneCount / todo.length : 1})` }} /></div><span className="tabular-nums">{t('{done} of {total}', { done: doneCount, total: todo.length })}</span></div>
              {now ? <form key={now.key} noValidate onSubmit={(e) => { e.preventDefault(); const w = wrong(now); if (w) return setWarn(w); next(now.key); }} className="flex animate-enter flex-wrap items-end gap-3">
                <div className="min-w-0 flex-1 basis-48">{now.field.type === 'TEXT' || now.field.type === 'NUMBER' || now.field.type === 'DROPDOWN' ? <><label htmlFor="answer" className="mb-1.5 block text-sm font-medium">{nameOf(now.field)}{!now.field.required && <span className="font-normal text-muted-foreground"> {t('(optional)')}</span>}</label>
                    {now.field.type === 'DROPDOWN' ? <select id="answer" autoFocus value={given(now).value ?? ''} onChange={(e) => put(now.key, { value: e.target.value || null })} className="h-11 w-full rounded-lg border border-input bg-white px-2.5 text-base shadow-xs"><option value="">{t('Choose an option')}</option>{now.field.options.choices?.map((c) => <option key={c}>{c}</option>)}</select>
                      : <Input id="answer" autoFocus autoComplete="off" inputMode={now.field.type === 'NUMBER' ? 'decimal' : now.field.options.format === 'EMAIL' ? 'email' : now.field.options.format === 'PHONE' ? 'tel' : undefined} maxLength={now.field.options.maxLength ?? 1000} aria-invalid={!!warn} aria-describedby={warn ? 'answer-note' : undefined} value={given(now).value ?? ''} onChange={(e) => put(now.key, { value: e.target.value })} className="text-base md:text-base" />}
                    {warn && <p id="answer-note" role="alert" className="mt-1.5 text-sm text-destructive">{t(warn)}</p>}</>
                  : now.field.type === 'RADIO' ? <fieldset><legend className="mb-1 text-sm font-medium">{titleOf(now.field)}{!now.field.required && <span className="font-normal text-muted-foreground"> {t('(optional)')}</span>}</legend><div className="flex max-h-40 flex-wrap gap-x-5 overflow-y-auto">{group(now).map((g) => <label key={g.key} className="flex min-h-9 items-center gap-2 text-sm"><input type="radio" name={now.key} checked={answer(g).value === 'true'} onChange={() => choose(g)} className="size-5 accent-[#5c8514]" />{nameOf(g.field)}</label>)}</div></fieldset>
                  : now.field.type === 'ATTACHMENT' ? <div className="flex min-h-11 flex-wrap items-center gap-3 text-sm"><span className="min-w-0 break-words"><span className="font-medium">{nameOf(now.field)}</span>{!now.field.required && <span className="text-muted-foreground"> {t('(optional)')}</span>}<span className="block text-xs text-muted-foreground">{answer(now).value ?? t('PDF or picture, up to 20 MB')}</span></span><label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border bg-white px-4 font-medium shadow-xs focus-within:ring-[3px] focus-within:ring-ring/50 hover:bg-accent"><PaperclipIcon />{t(busy ? 'Adding' : answer(now).fileId ? 'Change file' : 'Choose a file')}<input type="file" disabled={busy} accept="application/pdf,image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { void attach(now, e.target.files?.[0]); e.target.value = ''; }} /></label></div>
                  : now.field.type === 'CHECKBOX' ? <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={ok(now)} onChange={(e) => put(now.key, { value: e.target.checked ? 'true' : null })} className="size-5 accent-[#5c8514]" /><span>{now.field.label || t('Tick this box')}{!now.field.required && <span className="text-muted-foreground"> {t('(optional)')}</span>}</span></label>
                  : <p className="flex min-h-11 items-center text-sm">{ok(now) ? t('{field} added', { field: nameOf(now.field) }) : t(ASK[now.field.type]![0])}{!now.field.required && ` ${t('(optional)')}`}</p>}</div>
                {isImage(now.field) && <Button type="button" variant={ok(now) ? 'outline' : 'default'} className="h-11" onClick={() => sign(now, true)}>{t(ok(now) ? 'Change' : ASK[now.field.type]![1])}</Button>}
                {(!isImage(now.field) || ok(now) || !now.field.required) && <Button type="submit" className="h-11" disabled={busy || (now.field.required && !ok(now) && !wrong(now))}>{t(missing.some((m) => m !== now) ? 'Next' : 'Done')}</Button>}
              </form>
                : missing.length ? <div className="flex items-center justify-between gap-3"><p className="text-sm">{doneCount ? t('{count} required left', { count: missing.length }) : t('We will take you to each field.')}</p><Button className="h-11" onClick={() => next(null)}><ArrowDownIcon />{t(doneCount ? 'Next field' : 'Start')}</Button></div>
                : <div className="flex animate-enter flex-wrap items-center justify-between gap-3"><p className="text-sm">{view.documents.length > 1 ? t('Everything is filled in. Finish to sign all {count} documents.', { count: view.documents.length }) : t('Everything is filled in. Finish to sign this document.')}</p><Button size="lg" disabled={busy} onClick={finish}>{t(busy ? 'Signing' : 'Finish and sign')}</Button></div>}
            </div>}
        </div>
      </section>
      <SignatureDialogFor kind={asking ?? 'SIGNATURE'} open={!!asking} focusAfter={control} onOpenChange={(o) => !o && setAsking(null)} source={{ name: view.recipient.name, saved: [...made, ...view.saved], note: 'It is used for this request only.', create: (body) => api(`/sign/${id}/signatures`, json(body)) }} onChoose={async (s) => {
        try {
          // A signature from the person's own account is copied into this request first.
          const mineNow = view.saved.some((x) => x.id === s.id) ? await api<SignatureDto>(`/sign/${id}/signatures`, json({ kind: s.kind, savedId: s.id })) : s;
          setMade((all) => (all.some((x) => x.id === mineNow.id) ? all : [mineNow, ...all]));
          setAsking(null);
          if (now) { put(now.key, { signatureId: mineNow.id }); next(now.key, now.key); }
        } catch (e) { toast.error(t(errorMessage(e))); }
      }} />
      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}><DialogContent>{dialog === 'decline' ? <Decline id={id} sender={env.sender} done={async () => { if (view.recipient.inPerson) handBack('declined'); await refresh(); }} /> : dialog === 'reassign' ? <Reassign id={id} sender={env.sender} done={refresh} /> : null}</DialogContent></Dialog>
    </main>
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
