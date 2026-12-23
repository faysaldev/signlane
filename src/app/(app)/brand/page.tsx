'use client';
import { brandBody, type BrandSettingsDto, textOn } from '@/shared';
import { WarningIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { box, LoadError, Loading, Upgrade, useFeature } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { BrandLogo } from '@/components/brand';
import { FormField, FormProblem, SubmitButton, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { api, cachedBlobUrl, errorMessage, json } from '@/lib/api';
import { useMe } from '@/lib/hooks';

export default function BrandPage() {
  const on = useFeature('branding'), { data, error, mutate } = useSWR<BrandSettingsDto>('/brand', api, { revalidateOnFocus: false });
  return <PageFrame title="Brand">{!on && <Upgrade feature="branding" />}{error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data ? <Loading /> : on && <Editor brand={data} save={(b) => mutate(b, { revalidate: false })} />}</PageFrame>;
}
/** Whether almost everything that shows of a picture is so light that it disappears on white. */
async function tooLight(src: string): Promise<boolean> {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'), w = (c.width = 120), h = (c.height = Math.max(1, Math.round((120 * img.naturalHeight) / img.naturalWidth))), g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data;
  let seen = 0, dark = 0;
  for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]! / 255; if (a < 0.1) continue; seen++; const light = (0.2126 * px[i]! + 0.7152 * px[i + 1]! + 0.0722 * px[i + 2]!) * a + 255 * (1 - a); if (light < 205) dark++; }
  return seen > 0 && dark / seen < 0.03;
}
const toBase64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]!); r.onerror = no; r.readAsDataURL(f); });
function Editor({ brand, save }: { brand: BrandSettingsDto; save: (b: BrandSettingsDto) => Promise<unknown> }) {
  const [name, setName] = useState(brand.name), [color, setColor] = useState(brand.color), [text, setText] = useState(brand.emailText), [busy, setBusy] = useState(false);
  useEffect(() => { setColor(brand.color); }, [brand.color]);
  const f = useZodForm(brandBody, async (body) => { await save(await api('/brand', json(body, 'PUT'))); toast('Brand saved.'); }, () => ({ name, color, emailText: text }));
  const [faint, setFaint] = useState(false), url = brand.logoUrl;
  useEffect(() => { setFaint(false); if (!url) return; let on = true; void cachedBlobUrl(`brand:${url.split('?')[0]}`, () => url).then(tooLight).then((x) => on && setFaint(x), () => {}); return () => { on = false; }; }, [url]);
  const team = useMe().data?.workspace.name ?? 'Your team';
  const shown = /^#[0-9a-fA-F]{6}$/.test(color) ? color : brand.color;
  async function logo(file: File | undefined) {
    if (!file) return;
    if (file.size > 2_000_000) return void toast.error('Use a logo under 2 MB.');
    setBusy(true);
    try { await save(await api('/brand/logo', json({ image: await toBase64(file) }))); toast('Logo saved.'); } catch (e) { toast.error(errorMessage(e)); }
    setBusy(false);
  }
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <section className={box}>
        <div className="space-y-3"><h2 className="text-xl">Logo</h2><div className="flex h-28 items-center justify-center rounded-2xl paper bg-white p-4">{brand.logoUrl ? <BrandLogo brand={brand} className="h-16 max-w-60" /> : <span className="text-sm text-muted-foreground">No logo yet</span>}</div>
          {faint && <p role="status" className="flex gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn"><WarningIcon size={18} className="mt-px shrink-0" />This logo is so light that people will hardly see it on white pages and in emails. A darker version works better.</p>}
          <div className="flex gap-2"><label className="inline-flex h-10 cursor-pointer items-center rounded-lg border bg-panel px-4 text-sm font-medium shadow-xs focus-within:ring-[3px] focus-within:ring-ring/50 hover:bg-accent">{busy ? 'Saving' : 'Choose a logo'}<input type="file" className="sr-only" disabled={busy} accept="image/png,image/jpeg,image/webp" onChange={(e) => { void logo(e.target.files?.[0]); e.target.value = ''; }} /></label>{brand.logoUrl && <Button variant="ghost" onClick={async () => { try { await save(await api('/brand/logo', json({}, 'DELETE'))); } catch (e) { toast.error(errorMessage(e)); } }}>Remove logo</Button>}</div><p className="text-xs text-muted-foreground">PNG, JPEG or WebP, up to 2 MB</p></div>
        <form onSubmit={f.onSubmit} noValidate className="space-y-4"><FormProblem>{f.problem?.message}</FormProblem>
          <FormField label="Name shown to signers" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} hint="Leave it empty to use your team name" error={f.errors.name} />
          <div className="flex items-end gap-3"><input type="color" aria-label="Pick a colour" value={shown} onChange={(e) => setColor(e.target.value)} className="h-11 w-14 cursor-pointer rounded-lg border bg-panel p-1" /><div className="flex-1"><FormField label="Colour" value={color} maxLength={7} onChange={(e) => setColor(e.target.value)} error={f.errors.color} /></div></div>
          <div className="space-y-2"><Label htmlFor="email-text">Text at the end of emails (optional)</Label><textarea id="email-text" rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-lg border border-input bg-panel p-3 text-sm shadow-xs" /></div><SubmitButton busy={f.busy}>Save brand</SubmitButton></form>
      </section>
      <section className={box} aria-label="Preview"><h2 className="text-xl">What signers see</h2>
        <div className="rounded-2xl bg-frame p-4"><div className="space-y-4 rounded-2xl paper bg-white p-6 shadow-soft">{brand.logoUrl ? <BrandLogo brand={brand} /> : <p className="text-lg font-medium">{name.trim() || team}</p>}<p className="text-sm">{name.trim() || team} asks you to sign a document.</p><span className="inline-flex h-11 items-center rounded-lg px-5 text-sm font-medium" style={{ background: shown, color: textOn(shown) }}>Review and sign</span>{text && <p className="whitespace-pre-line break-words text-sm text-muted-foreground">{text}</p>}</div></div>
      </section>
    </div>
  );
}
