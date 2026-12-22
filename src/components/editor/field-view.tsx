'use client';
import { FIELD_TEXT_PADDING, FIELD_TYPES, type FieldInput, fieldName, type FieldType, fitFontSize, formatDateValue, formatNumber, isImageField, type SignatureDto } from '@/shared';
import { useEffect, useState } from 'react';
import { cachedBlobUrl } from '@/lib/api';
import { useT } from '@/lib/lang';

export const FIELD_LABEL = Object.fromEntries(FIELD_TYPES.map((t) => [t, fieldName(t)])) as Record<FieldType, string>;
let ctx: CanvasRenderingContext2D | null = null;
function widthAtSize1(text: string): number { ctx ??= document.createElement('canvas').getContext('2d')!; ctx.font = '100px "Field Text"'; return ctx.measureText(text).width / 100; }

/** Previews a field with the same numbers the server uses: PDF points and the same font. */
export function FieldContent({ field: f, width, height, signature, hint = FIELD_LABEL[f.type], ink }: { field: FieldInput; width: number; height: number; signature?: SignatureDto; hint?: string; ink?: string }) {
  const [, ready] = useState(false);
  useEffect(() => { document.fonts.load('16px "Field Text"').then(() => ready(true), () => {}); }, []);
  if (f.type === 'CHECKBOX') {
    const s = Math.min(width, height), b = Math.max(0.5, s * 0.06);
    return <svg viewBox={`0 0 ${width} ${height}`} className="size-full" aria-hidden><g transform={`translate(${(width - s) / 2} ${(height - s) / 2})`} fill="none" stroke="#0F0F0F" strokeLinecap="round"><rect x={s * 0.05} y={s * 0.05} width={s * 0.9} height={s * 0.9} strokeWidth={b} />{f.value === 'true' && <path d={`M${s * 0.24} ${s * 0.5}L${s * 0.43} ${s * 0.7}L${s * 0.77} ${s * 0.3}`} strokeWidth={s * 0.1} />}</g></svg>;
  }
  if (f.type === 'RADIO') { const s = Math.min(width, height); return <svg viewBox={`0 0 ${width} ${height}`} className="size-full" aria-hidden><circle cx={width / 2} cy={height / 2} r={s * 0.45} fill="none" stroke="#0F0F0F" strokeWidth={Math.max(0.5, s * 0.06)} />{f.value === 'true' && <circle cx={width / 2} cy={height / 2} r={s * 0.24} fill="#0F0F0F" />}</svg>; }
  if (isImageField(f.type)) return signature ? <SignatureImage signature={signature} /> : <Hint text={hint} width={width} height={height} ink={ink} />;
  const text = f.value ? (f.type === 'DATE' ? formatDateValue(f.value) : f.type === 'FORMULA' ? formatNumber(f.value, f.options.decimals ?? 2) : f.type === 'NUMBER' && Number.isFinite(Number(f.value)) ? formatNumber(f.value) : f.value) : '';
  if (!text) return <Hint text={hint} width={width} height={height} ink={ink} />;
  const size = fitFontSize(f.fontSize, widthAtSize1(text), width, height);
  return <svg viewBox={`0 0 ${width} ${height}`} className="size-full overflow-visible" aria-hidden><text x={FIELD_TEXT_PADDING} y={height - (height - size * 0.714) / 2} fontSize={size} fontFamily="Field Text" fill="#0F0F0F" xmlSpace="preserve">{text}</text></svg>;
}
function Hint({ text, width, height, ink = '#3d5a08' }: { text: string; width: number; height: number; ink?: string }) {
  return <svg viewBox={`0 0 ${width} ${height}`} className="size-full" aria-hidden><text x={width / 2} y={height / 2} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(12, height * 0.55, width / (text.length * 0.6))} fill={ink} className="font-sans">{text}</text></svg>;
}
export function SignatureImage({ signature, className = 'size-full object-contain' }: { signature: SignatureDto; className?: string }) {
  const [src, setSrc] = useState<string>(), t = useT();
  useEffect(() => { let on = true; cachedBlobUrl(`signature:${signature.id}`, () => signature.url).then((u) => on && setSrc(u), () => {}); return () => { on = false; }; }, [signature.id, signature.url]);
  return src ? <img src={src} alt={t(FIELD_LABEL[signature.kind])} draggable={false} className={className} /> : <span className="block size-full animate-pulse rounded bg-black/5" />;
}
