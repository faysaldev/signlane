'use client';
import type { SignatureDto, SignatureKind } from '@/shared';
import { ImageIcon, PencilLineIcon, TextTIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useCallback, useEffect, useRef, useState } from 'react';
import SignaturePad from 'signature_pad';
import { FormProblem } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, errorMessage } from '@/lib/api';
import { useMe, useSignatures } from '@/lib/hooks';
import { useT } from '@/lib/lang';
import { SignatureImage } from './field-view';

const TABS = [{ key: 'DRAW', label: 'Draw', icon: PencilLineIcon }, { key: 'TYPE', label: 'Type', icon: TextTIcon }, { key: 'UPLOAD', label: 'Upload', icon: ImageIcon }] as const;
type Method = (typeof TABS)[number]['key'];
const KINDS: Record<SignatureKind, { title: string; save: string; methods: Method[] }> = {
  SIGNATURE: { title: 'Your signature', save: 'Save signature', methods: ['DRAW', 'TYPE', 'UPLOAD'] }, INITIALS: { title: 'Your initials', save: 'Save initials', methods: ['DRAW', 'TYPE', 'UPLOAD'] },
  STAMP: { title: 'Your stamp', save: 'Save stamp', methods: ['UPLOAD'] }, DRAWING: { title: 'Your drawing', save: 'Save drawing', methods: ['DRAW'] },
};
const FONTS = ['--font-script-1', '--font-script-2', '--font-script-3', '--font-script-4'];
const INK = '#101828';

async function typedImage(text: string, cssVar: string): Promise<string> {
  // The variable also names a fallback based on Arial. Loading that one fails on devices without Arial.
  const family = getComputedStyle(document.documentElement).getPropertyValue(cssVar).split(',')[0];
  const font = `160px ${family}, cursive`;
  await document.fonts.load(`160px ${family}`, text);
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  x.font = font;
  c.width = Math.min(3000, Math.ceil(x.measureText(text).width) + 160); c.height = 360;
  x.font = font; x.fillStyle = INK; x.textBaseline = 'middle';
  x.fillText(text, 80, 180, c.width - 160);
  return c.toDataURL('image/png');
}

export interface SignatureSource { name: string; saved: SignatureDto[]; create: (body: { kind: SignatureKind; method: Method; image: string }) => Promise<SignatureDto>; note: string }
interface Props { kind: SignatureKind; open: boolean; onOpenChange: (o: boolean) => void; onChoose: (s: SignatureDto) => void | Promise<void>; /** Where the keyboard goes after closing. */ focusAfter?: () => HTMLElement | null | undefined; showSaved?: boolean }

/** For the logged in person: signatures are kept in their account. */
export function SignatureDialog({ showSaved = true, ...props }: Props) {
  const { data: me } = useMe();
  const { data, mutate } = useSignatures();
  const create: SignatureSource['create'] = async (body) => { const s = await api<SignatureDto>('/signatures', { method: 'POST', body }); void mutate(); return s; };
  return <SignatureDialogFor {...props} source={{ name: me?.name ?? '', saved: showSaved ? (data?.items ?? []) : [], create, note: 'Create one now. We save it so you can use it again.' }} />;
}
export function SignatureDialogFor({ kind, open, onOpenChange, onChoose, source, focusAfter }: Omit<Props, 'showSaved'> & { source: SignatureSource }) {
  const t = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={(e) => { const el = focusAfter?.(); if (el) { e.preventDefault(); el.focus({ preventScroll: true }); } }} className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogTitle>{t(KINDS[kind].title)}</DialogTitle>
        <DialogDescription>{t(source.note)}</DialogDescription>
        <Creator key={kind} kind={kind} source={source} onChoose={onChoose} />
      </DialogContent>
    </Dialog>
  );
}

function Creator({ kind, source, onChoose }: Pick<Props, 'kind' | 'onChoose'> & { source: SignatureSource }) {
  const t = useT(), [method, setMethod] = useState<Method>(KINDS[kind].methods[0]!);
  const [text, setText] = useState<string | null>(null);
  const [font, setFont] = useState(FONTS[0]!);
  const [image, setImage] = useState('');
  const [drawn, setDrawn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const pad = useRef<SignaturePad | null>(null);
  const suggestion = kind === 'SIGNATURE' ? source.name : source.name.split(/\s+/).map((w) => w[0]).join('').toUpperCase();
  const typed = (text ?? suggestion).slice(0, kind === 'SIGNATURE' ? 60 : 6);
  const mine = source.saved.filter((s) => s.kind === kind);

  const attach = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const p = new SignaturePad(canvas, { penColor: INK, minWidth: 1.2, maxWidth: 3.4 });
    const resize = () => { const r = Math.max(2, devicePixelRatio), strokes = p.toData(); canvas.width = canvas.offsetWidth * r; canvas.height = canvas.offsetHeight * r; canvas.getContext('2d')!.scale(r, r); p.fromData(strokes); };
    p.addEventListener('endStroke', () => setDrawn(!p.isEmpty()));
    const ro = new ResizeObserver(resize); ro.observe(canvas);
    pad.current = p; setDrawn(false);
    return () => { ro.disconnect(); p.off(); pad.current = null; };
  }, []);

  async function save() {
    setBusy(true); setProblem('');
    try {
      const data = method === 'DRAW' ? pad.current!.toDataURL('image/png') : method === 'TYPE' ? await typedImage(typed.trim(), font) : image;
      await onChoose(await source.create({ kind, method, image: data.slice(data.indexOf(',') + 1) }));
    } catch (e) { setProblem(errorMessage(e)); }
    setBusy(false);
  }
  const ready = method === 'DRAW' ? drawn : method === 'TYPE' ? !!typed.trim() : !!image;
  return (
    <div className="space-y-5">
      {mine.length > 0 && (
        <div className="space-y-2"><p className="text-sm font-medium">{t('Saved')}</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{mine.slice(0, 6).map((s) => <button key={s.id} onClick={() => void onChoose(s)} className="flex h-24 flex-col rounded-2xl border bg-tile p-3 transition-[box-shadow,border-color] duration-200 hover:border-panel hover:shadow-lift"><span className="block min-h-0 w-full flex-1"><SignatureImage signature={s} /></span>{(s.name || s.isDefault) && <span className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs text-muted-foreground"><span className="truncate">{s.name}</span>{s.isDefault && <span className="shrink-0 rounded-full bg-segment px-1.5 text-foreground">{t('Default')}</span>}</span>}</button>)}</div></div>
      )}
      {KINDS[kind].methods.length > 1 && <div role="tablist" aria-label={t('How to create it')} className="flex rounded-xl bg-segment p-1">
        {TABS.map((x) => <button key={x.key} role="tab" aria-selected={method === x.key} onClick={() => { setMethod(x.key); setProblem(''); }} className={cn('flex h-9 flex-1 items-center justify-center gap-2 rounded-lg text-sm', method === x.key ? 'bg-raised shadow-soft' : 'text-muted-foreground')}><x.icon size={17} />{t(x.label)}</button>)}
      </div>}
      <FormProblem>{problem}</FormProblem>
      {method === 'DRAW' && (
        <div className="relative"><canvas ref={attach} aria-label={t('Drawing area')} className="h-44 w-full touch-none rounded-2xl border bg-tile" /><span className="pointer-events-none absolute inset-x-8 bottom-10 border-b border-dashed border-line" />
          {drawn ? <button className="absolute right-3 top-3 rounded-lg bg-raised px-3 py-1 text-sm shadow-soft" onClick={() => { pad.current?.clear(); setDrawn(false); }}>{t('Clear')}</button> : <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">{t('Draw here with your mouse or finger')}</span>}</div>
      )}
      {method === 'TYPE' && (
        <div className="space-y-3"><Input aria-label={t(kind === 'SIGNATURE' ? 'Name' : 'Initials')} value={typed} onChange={(e) => setText(e.target.value)} />
          <div role="radiogroup" aria-label={t('Style')} className="grid grid-cols-2 gap-2">{FONTS.map((f, i) => <button key={f} role="radio" aria-checked={font === f} aria-label={t('Style {n}', { n: i + 1 })} onClick={() => setFont(f)} className={cn('h-20 overflow-hidden rounded-2xl border bg-tile px-3 whitespace-nowrap @container', font === f && 'border-foreground bg-panel')} style={{ fontFamily: `var(${f}), cursive` }}>{/* long names shrink to fit */}<span style={{ fontSize: `min(1.875rem, ${200 / Math.max(4, typed.length)}cqw)` }}>{typed || t('Name')}</span></button>)}</div></div>
      )}
      {method === 'UPLOAD' && (
        <label className="flex h-44 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-tile p-4 text-center text-sm focus-within:ring-2 focus-within:ring-ring">
          {image ? <img src={image} alt={t('Your upload')} className="h-full object-contain mix-blend-multiply" /> : <><ImageIcon size={28} />{t(kind === 'STAMP' ? 'Choose a picture of your stamp' : 'Choose a PNG or JPEG photo')}<span className="text-muted-foreground">{t(kind === 'STAMP' ? 'PNG or JPEG on a white background. Up to 2.5 MB.' : 'Dark ink on white paper works best. Up to 2.5 MB.')}</span></>}
          <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; setProblem(''); if (f.size > 2.6e6) return setProblem('This image is too large. Use one under 2.5 MB.'); const r = new FileReader(); r.onload = () => setImage(String(r.result)); r.readAsDataURL(f); }} />
        </label>
      )}
      <Button size="lg" className="w-full" disabled={!ready || busy} onClick={save}>{t(busy ? 'Saving' : KINDS[kind].save)}</Button>
    </div>
  );
}
