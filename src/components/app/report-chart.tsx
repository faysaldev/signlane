'use client';
import type { ReportDto } from '@/shared';
import { useEffect, useRef, useState } from 'react';

const DAY = 86_400_000, SENT = '#4F8FD0', DONE = '#6f9c1c', H = 220, TOP = 24, LEFT = 32;
export interface Bucket { label: string; long: string; sent: number; completed: number }
const day = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
/** Days up to a month, then weeks, then months, so bars stay readable. */
export function buckets(days: ReportDto['days'], from: string, to: string, narrow = false): Bucket[] {
  const a = Date.parse(from), b = Date.parse(to), n = (b - a) / DAY + 1, map = new Map<number, Bucket>(), daily = narrow ? 10 : 31;
  const start = (t: number) => { if (n <= daily) return t; if (n <= 120) return a + Math.floor((t - a) / (7 * DAY)) * 7 * DAY; const d = new Date(t); return Math.max(a, Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); };
  for (let t = a; t <= b; t += DAY) { const s = start(t); if (!map.has(s)) map.set(s, { label: n > 120 ? day(s, { month: 'short' }) : day(s, { day: 'numeric', month: 'short' }), long: n <= daily ? day(s, { day: 'numeric', month: 'long', year: 'numeric' }) : n <= 120 ? `Week from ${day(s, { day: 'numeric', month: 'long' })}` : day(s, { month: 'long', year: 'numeric' }), sent: 0, completed: 0 }); }
  for (const d of days) { const x = map.get(start(Date.parse(d.day))); if (x) { x.sent += d.sent; x.completed += d.completed; } }
  return [...map.values()];
}
const bar = (x: number, y: number, w: number, h: number) => { const r = Math.min(4, w / 2, h); return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`; };
export function ReportChart({ days, from, to, what = 'Envelopes', done = 'Completed' }: { what?: string; done?: string; days: ReportDto['days']; from: string; to: string }) {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(0), [on, setOn] = useState<number | null>(null);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(e!.contentRect.width)); o.observe(ref.current!); return () => o.disconnect(); }, []);
  const data = buckets(days, from, to, w < 560);
  const max = Math.max(1, ...data.map((d) => d.sent)), step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10_000].find((s) => max / s <= 4) ?? Math.ceil(max / 4), top = Math.ceil(max / step) * step;
  const slot = (w - LEFT) / data.length, b = Math.max(2, Math.min(18, (slot - 6) / 2)), y = (v: number) => TOP + H - (v / top) * H, every = Math.ceil(data.length / Math.max(1, Math.floor((w - LEFT) / 64))), peak = data.findIndex((d) => d.sent === max);
  const x = (i: number) => LEFT + slot * (i + 0.5), now = on === null ? null : data[on]!;
  return (
    <figure className="space-y-3">
      <figcaption className="flex gap-5 text-sm">{[[SENT, 'Sent'], [DONE, done]].map(([c, t]) => <span key={t} className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-sm" style={{ background: c }} />{t}</span>)}</figcaption>
      <div ref={ref} className="relative" onPointerLeave={() => setOn(null)}>
        {w > 0 && <svg width={w} height={TOP + H + 28} role="img" aria-label={`${what} sent and ${done.toLowerCase()} over time. The same numbers are in the table below.`} className="block text-xs">
          {Array.from({ length: top / step + 1 }, (_, i) => <g key={i}><line x1={LEFT} x2={w} y1={y(i * step)} y2={y(i * step)} stroke={i ? 'var(--border)' : 'var(--line)'} /><text x={LEFT - 8} y={y(i * step) + 4} textAnchor="end" className="fill-muted-foreground">{i * step}</text></g>)}
          {data.map((d, i) => <g key={i} opacity={on === null || on === i ? 1 : 0.45} className="transition-opacity duration-200">{d.sent > 0 && <path d={bar(x(i) - b - 1, y(d.sent), b, y(0) - y(d.sent))} fill={SENT} />}{d.completed > 0 && <path d={bar(x(i) + 1, y(d.completed), b, y(0) - y(d.completed))} fill={DONE} />}{i % every === 0 && <text x={x(i)} y={TOP + H + 20} textAnchor="middle" className="fill-muted-foreground">{d.label}</text>}{i === peak && d.sent > 0 && on === null && <text x={x(i) - b / 2 - 1} y={y(d.sent) - 6} textAnchor="middle" className="fill-foreground font-medium">{d.sent}</text>}<rect x={LEFT + slot * i} y={0} width={slot} height={TOP + H + 28} fill="transparent" onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)} /></g>)}
        </svg>}
        {now && <div className="pointer-events-none absolute top-0 w-44 rounded-xl border bg-raised p-3 text-xs shadow-lift" style={{ left: Math.min(Math.max(0, x(on!) - 88), Math.max(0, w - 176)) }}><p className="mb-1 text-muted-foreground">{now.long}</p><p className="flex justify-between"><span>Sent</span><strong className="font-medium">{now.sent}</strong></p><p className="flex justify-between"><span>{done}</span><strong className="font-medium">{now.completed}</strong></p></div>}
      </div>
    </figure>
  );
}
