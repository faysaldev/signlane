'use client';
import { ArrowUpRightIcon, CheckCircleIcon, CloudArrowUpIcon, FileDashedIcon, FileTextIcon, GearSixIcon, MagnifyingGlassIcon, SignatureIcon, SquaresFourIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { useAnimate } from 'motion/react';
import { useEffect, useRef } from 'react';
import { CardFace } from '@/components/app/doc-card';
import { Folder, SignaturePaper } from '@/components/art/folder';
import { Logo } from '@/components/logo';
import { StatusPill, type VisualStatus } from '@/components/status';

const W = 1280, H = 832;
const GLIDE = [0.65, 0, 0.35, 1] as const, ENTER = [0.22, 1, 0.36, 1] as const;
/** Camera positions: the point of the dashboard to centre on, the zoom, and the tilt. */
type Shot = { cx: number; cy: number; zoom: number; rx?: number; ry?: number; rz?: number };
const SHOTS = {
  full: { cx: W / 2, cy: H / 2, zoom: 0.9 },
  actions: { cx: 560, cy: 270, zoom: 1.45, rx: 14, ry: 12, rz: -1 }, actionsEnd: { cx: 520, cy: 280, zoom: 1.5, rx: 13, ry: 9, rz: -1 },
  recent: { cx: 860, cy: 430, zoom: 1.45, rx: 14, ry: -14, rz: 2 }, recentEnd: { cx: 940, cy: 430, zoom: 1.5, rx: 12, ry: -11, rz: 1.5 },
  table: { cx: 880, cy: 640, zoom: 1.5, rx: 18, ry: 13, rz: -1.5 }, tableEnd: { cx: 960, cy: 650, zoom: 1.55, rx: 15, ry: 10, rz: -1 },
} satisfies Record<string, Shot>;
const pose = (s: Shot) => ({ x: (W / 2 - s.cx) * s.zoom, y: (H / 2 - s.cy) * s.zoom, scale: s.zoom, rotateX: s.rx ?? 0, rotateY: s.ry ?? 0, rotateZ: s.rz ?? 0 });

const DOCS: { name: string; status: VisualStatus; date: string; pages: string }[] = [
  { name: 'Harbour lease renewal', status: 'draft', date: '19 Dec 2026', pages: '14 pages' },
  { name: 'Freelance agreement', status: 'signed', date: '17 Dec 2026', pages: '6 pages' },
  { name: 'Supplier terms', status: 'signed', date: '11 Dec 2026', pages: '9 pages' },
  { name: 'Volunteer consent form', status: 'signed', date: '03 Dec 2026', pages: '2 pages' },
];

/** A live HTML copy of the dashboard, filmed by a virtual camera. Decorative, so hidden from screen readers. */
export function HeroDemo() {
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = stage.current!, root = scope.current;
    const fit = () => { root.style.setProperty('--fit', String(Math.max(el.clientWidth / W, 0.42))); };
    const sizes = new ResizeObserver(fit); sizes.observe(el); fit();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(max-width: 767px)').matches;
    if (still) {
      void animate('[data-cam]', pose({ cx: 600, cy: 400, zoom: 1, rx: 12, ry: 10, rz: -1 }), { duration: 0 });
      return () => sizes.disconnect();
    }
    let alive = true, visible = false, wake = () => {};
    const seen = new IntersectionObserver((all) => { const e = all.at(-1); visible = !!e?.isIntersecting; if (visible) wake(); }); seen.observe(el);
    const q = (s: string) => root.querySelector<HTMLElement>(s)!;
    const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
    // Leaving the page removes the elements, so the next step has to stop the sequence.
    const STOPPED = Symbol('stopped');
    const move = ((...args: Parameters<typeof animate>) => { if (!alive) throw STOPPED; return animate(...args); }) as typeof animate;
    const glide = (s: Shot, duration = 0.95) => move('[data-cam]', pose(s), { duration, ease: GLIDE });
    const drift = (s: Shot, duration: number) => move('[data-cam]', pose(s), { duration, ease: 'linear' });
    const flag = (name: string, on: boolean) => q(`[data-target="${name}"]`).toggleAttribute('data-on', on);
    /** Moves the pointer onto an element, in dashboard coordinates so it follows the camera. */
    async function point(name: string) {
      let x = 0, y = 0;
      const target = q(`[data-target="${name}"]`);
      for (let n: HTMLElement | null = target; n && !n.hasAttribute('data-cam'); n = n.offsetParent as HTMLElement | null) { x += n.offsetLeft; y += n.offsetTop; }
      x += target.offsetWidth * 0.6; y += target.offsetHeight * 0.6;
      await move('[data-pointer]', { x: [x + 120, x], y: [y + 90, y], opacity: [0, 1, 1] }, { duration: 0.7, ease: ENTER });
      flag(name, true);
    }
    async function click(name: string) {
      await move('[data-ring]', { scale: [0.3, 1], opacity: [0.6, 0] }, { duration: 0.45, ease: ENTER });
      await wait(0.25);
      flag(name, false);
      await move('[data-pointer]', { opacity: 0 }, { duration: 0.25 });
    }
    async function play() {
      await move('[data-cam]', pose(SHOTS.full), { duration: 0 });
      while (alive) {
        if (!visible) await new Promise<void>((r) => { wake = r; });
        if (!alive) return;
        await wait(1);
        await move('[data-load]', { opacity: 0 }, { duration: 0.18 });
        const items = [...root.querySelectorAll('[data-load]')];
        items.forEach((n, i) => void move(n, { opacity: [0, 1], filter: ['blur(8px)', 'blur(0px)'], y: [8, 0] }, { duration: 0.45, delay: 0.12 + i * 0.07, ease: ENTER }));
        await glide(SHOTS.actions, 1.1);
        void drift(SHOTS.actionsEnd, 2.4);
        await wait(0.5); await point('import'); await wait(0.25); await click('import');
        await glide(SHOTS.recent);
        void drift(SHOTS.recentEnd, 1.9); await wait(1.9);
        await glide(SHOTS.table);
        void drift(SHOTS.tableEnd, 3);
        root.querySelectorAll('[data-row]').forEach((n, i) => void move(n, { backgroundColor: ['rgba(241,241,236,0)', 'rgba(241,241,236,1)', 'rgba(241,241,236,0)'] }, { duration: 0.9, delay: 0.2 + i * 0.3 }));
        await wait(0.9); await point('sign'); await wait(0.35); await click('sign');
        await glide(SHOTS.full, 1.05);
        await wait(0.8);
      }
    }
    play().catch((e) => { if (e !== STOPPED) throw e; });
    return () => { alive = false; wake(); sizes.disconnect(); seen.disconnect(); };
  }, [animate, scope]);

  const nav = [[SquaresFourIcon, 'Overview'], [FileTextIcon, 'My files'], [SignatureIcon, 'Signatures'], [GearSixIcon, 'Settings']] as const;
  const quick = 'relative flex flex-1 flex-col items-center rounded-card border bg-tile pb-4 pt-4 transition-[translate,box-shadow,border-color] duration-200 ease-enter data-on:-translate-y-1 data-on:border-white data-on:shadow-lift';
  return (
    <div ref={stage} aria-hidden inert className="relative h-[clamp(22rem,56vw,44rem)] overflow-hidden rounded-panel bg-backdrop select-none" style={{ perspective: 1800 }}>
      <div ref={scope} className="absolute left-1/2 top-1/2" style={{ width: W, height: H, marginLeft: -W / 2, marginTop: -H / 2, transform: 'scale(var(--fit, .8))', transformStyle: 'preserve-3d' }}>
        <div data-cam className="relative flex size-full rounded-panel bg-frame p-2 text-left" style={{ boxShadow: '0 50px 90px -20px rgb(60 62 48 / .5)', transform: 'scale(.9)' }}>
          <div className="flex w-52 flex-col gap-1 p-3">
            <div data-load><Logo /></div>
            <div data-load className="my-4 flex h-9 items-center gap-2 rounded-xl bg-well px-3 text-sm text-menu"><MagnifyingGlassIcon />Search</div>
            {nav.map(([I, l], i) => <div data-load key={l} className={cn('flex h-9 items-center gap-3 rounded-xl px-3 text-sm', i ? 'text-menu' : 'bg-white shadow-soft')}><I size={17} />{l}</div>)}
          </div>
          <div className="relative flex-1 space-y-5 rounded-panel bg-white px-8 py-5">
            <p data-load className="text-xl font-medium">Quick actions</p>
            <div className="flex gap-4">
              <div data-load className="flex flex-1"><div data-target="import" className={quick}><Folder tone="blue"><CloudArrowUpIcon size={32} className="text-[#4F8FD0]" /></Folder><p className="mt-3 font-medium">Import a PDF</p><p className="text-xs text-muted-foreground">Up to 50 MB</p></div></div>
              <div data-load className="flex flex-1"><div className={quick}><Folder tone="teal"><span className="rounded-full border border-white/40 bg-white/15 px-3 py-1 text-xs text-white">Sign now</span></Folder><p className="mt-3 font-medium">Continue signing</p><p className="text-xs text-muted-foreground">1 draft to finish</p></div></div>
              <div data-load className="flex flex-1"><div className={quick}><Folder tone="orange" papers={<SignaturePaper />}><span className="rounded-full bg-white/70 px-3 py-1 text-xs text-[#5d210b]">3 saved</span></Folder><p className="mt-3 font-medium">Your signature</p><p className="text-xs text-muted-foreground">Draw, type or upload</p></div></div>
            </div>
            <div data-load className="flex justify-between text-xl font-medium">Recent<span className="flex items-center gap-1 text-sm">View all<ArrowUpRightIcon size={13} /></span></div>
            <div className="flex gap-4">{DOCS.map((d, i) => <div data-load key={d.name} className="min-w-0 flex-1 rounded-card bg-card-soft p-2"><CardFace status={d.status} title={d.name} meta={d.pages} preview={<MiniPage kind={i} />} /></div>)}</div>
            <div data-load className="flex items-center justify-between text-xl font-medium">Documents<span className="flex rounded-xl bg-segment p-1 text-xs font-normal"><span className="flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 shadow-soft"><FileTextIcon />All 4</span><span className="flex items-center gap-1 px-3"><FileDashedIcon />Drafts 1</span><span className="flex items-center gap-1 px-3"><CheckCircleIcon />Signed 3</span></span></div>
            <div className="text-sm">{DOCS.map((d, i) => (
              <div data-load key={d.name}><div data-row className="flex h-12 items-center rounded-lg border-b px-3"><span className="flex-1 font-medium">{d.name}</span><span className="w-32"><StatusPill status={d.status} className="border-border bg-white" /></span><span className="w-32 text-muted-foreground">{d.date}</span><span className="w-24">{i === 0 ? <span data-target="sign" className="relative inline-block rounded-lg bg-primary px-3 py-1.5 font-medium text-primary-foreground transition-shadow duration-200 data-on:shadow-glow">Sign now</span> : <span className="inline-block rounded-lg border px-3 py-1.5 font-medium">Download</span>}</span></div></div>
            ))}</div>
          </div>
          <div data-pointer className="absolute left-0 top-0 z-10 opacity-0">
            <span data-ring className="absolute -left-5 -top-5 size-11 rounded-full border-2 border-foreground/50 opacity-0" />
            <svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2v19l5-4.500 3.500 7.500 3.500-1.500L10.500 15H18Z" fill="#0F0F0F" stroke="#fff" strokeWidth="1.500" strokeLinejoin="round" /></svg>
          </div>
        </div>
      </div>
    </div>
  );
}
function MiniPage({ kind }: { kind: number }) {
  const bar = (w: string, c = 'bg-[#DFDFDA]') => <div className={cn('h-1 rounded-full', c)} style={{ width: w }} />;
  return (
    <div className="h-36 space-y-2 p-3">
      {bar('55%', 'bg-foreground')}{bar('75%')}
      {kind === 0 && <svg viewBox="0 0 110 60" className="w-full"><g fill="#FFF4ED" stroke="#E9A47F"><path d="M1 1h50v34H1zM51 1h58v22H51zM51 23h58v36H51zM1 35h50v24H1z" /></g></svg>}
      {kind === 1 && <div className="space-y-1 pt-1 text-[7px]">{[['Research', '$1,840'], ['Design', '$4,275'], ['Handover', '$1,160']].map(([a, b]) => <div key={a} className="flex justify-between border-b pb-1"><span>{a}</span><span>{b}</span></div>)}<div className="flex justify-between font-semibold"><span>Total</span><span className="text-[#2c7a1c]">$7,275</span></div></div>}
      {kind > 1 && <>{bar('100%')}{bar('92%')}{bar('97%')}{bar('60%')}<div className="pt-1 font-script text-lg leading-none">{kind === 2 ? 'Nadia Voss' : 'Tomas Reed'}</div></>}
    </div>
  );
}
