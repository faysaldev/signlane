'use client';
import { type Block, blockHtml, calcPrices, type Currency, describeVideo, fillVariables, priceLine, priceVariables, type PriceItem, type PricingBlock, PROPOSAL_CSS, type ProposalContent, qty, sections, sectionTitle, type Selection, selectionProblem, SIZES, sumRows, type Theme, totals, videoOf } from '@/shared';
import { PlayIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import { type CSSProperties, Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { CalculatorShown, EmbedShown } from './extras';
import { HundredthsInput } from './inputs';

type Shown = Omit<ProposalContent, 'client' | 'term'>;
/** On a phone, columns go below each other and tables get smaller cells. */
const SCREEN_CSS = `${PROPOSAL_CSS}@media(max-width:640px){.pp .pp-columns{grid-auto-flow:row}.pp table{font-size:.85em}.pp th,.pp td{padding:.6em .45em}.pp h1{font-size:1.9em}}`;
export const themeStyle = (t: Theme) => ({ '--pp-font': t.font === 'serif' ? 'var(--font-serif-text), Georgia, serif' : 'var(--font-jakarta), sans-serif', '--pp-accent': t.accent, '--pp-size': SIZES[t.size] }) as CSSProperties;
export const ProposalStyle = () => <style dangerouslySetInnerHTML={{ __html: SCREEN_CSS }} />;

/** The one way a proposal looks on screen: preview, client page and older versions. The words and sums come from the same code as the PDF. */
export function ProposalView({ content: c, variables, assets: latest, selection, onSelect, onSection, wrap = (_b, x) => x, className }: {
  content: Shown; variables: Record<string, string>; assets: Record<string, string>; selection?: Selection; onSelect?: (s: Selection) => void;
  /** Called with the page the reader is on. */ onSection?: (n: number) => void; wrap?: (b: Block, inner: ReactNode) => ReactNode; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null), pages = useMemo(() => sections(c.blocks), [c.blocks]);
  // Picture links change with every refresh. Keeping the first one stops pictures from loading again and again.
  const kept = useRef<Record<string, string>>({}); for (const [id, url] of Object.entries(latest)) kept.current[id] ??= url;
  const assets = kept.current;
  const values = useMemo(() => ({ ...variables, ...priceVariables(c, selection) }), [variables, c, selection]);
  const prices = useMemo(() => calcPrices(c, selection), [c, selection]);
  useEffect(() => {
    if (!onSection || !box.current) return;
    const seen = new Map<Element, number>(), watch = new IntersectionObserver((list) => { for (const e of list) seen.set(e.target, e.intersectionRect.height); const top = [...seen].sort((a, b) => b[1] - a[1])[0]; if (top?.[1]) onSection(Number((top[0] as HTMLElement).dataset.section)); }, { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] });
    for (const el of box.current.querySelectorAll('[data-section]')) watch.observe(el);
    return () => watch.disconnect();
  }, [onSection, pages.length]);
  const one = (b: Block) => {
    if (b.type === 'pricing' && b.items.length && onSelect && selection) return <Choices block={b} currency={c.currency} values={values} selection={selection} onSelect={onSelect} />;
    if (b.type === 'video') return <Video block={b} values={values} />;
    if (b.type === 'embed') return <EmbedShown block={b} values={values} />;
    if (b.type === 'calculator') return <CalculatorShown block={b} values={values} prices={prices} currency={c.currency} />;
    const html = <div dangerouslySetInnerHTML={{ __html: blockHtml(b, { variables: values, assets, currency: c.currency, selection }) }} />;
    return b.type === 'table' ? <div tabIndex={0} role="region" aria-label="Table" className="overflow-x-auto rounded">{html}</div> : html;
  };
  return (
    <div ref={box} style={themeStyle(c.theme)} className={cn('space-y-4', className)}><ProposalStyle />
      {pages.map((page, n) => (
        <section key={n} data-section={n} aria-label={sectionTitle(page, n)} className="pp stagger animate-enter rounded-card paper bg-white px-5 py-8 shadow-soft sm:px-12 sm:py-12" >
          {n === 0 && <h1>{fillVariables(c.title, values)}</h1>}
          {page.map((b) => <Fragment key={b.id}>{wrap(b, one(b))}</Fragment>)}
        </section>
      ))}
    </div>
  );
}
function Video({ block: b, values }: { block: Extract<Block, { type: 'video' }>; values: Record<string, string> }) {
  const [on, setOn] = useState(false), v = videoOf(b.url), title = describeVideo(b, values);
  if (!v) return null;
  if (!on) return <button type="button" onClick={() => setOn(true)} className="group my-4 flex aspect-video w-full flex-col items-center justify-center gap-4 rounded-2xl bg-[#1d2625] p-4 text-center text-white"><span className="flex size-16 items-center justify-center rounded-full bg-panel text-[#0f0f0f] transition-transform duration-500 ease-enter group-hover:scale-105"><PlayIcon size={26} weight="fill" /></span><span>{title}<span className="block text-xs text-white/80">Loads from {v.site === 'youtube' ? 'YouTube' : 'Vimeo'} when you press play</span></span></button>;
  return <iframe title={title} className="my-4 aspect-video w-full rounded-2xl border-0" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" src={v.site === 'youtube' ? `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1` : `https://player.vimeo.com/video/${v.id}?autoplay=1&dnt=1`} />;
}
/** A price table the client can change: switch options, choose one of several, and set quantities. */
function Choices({ block: b, currency, values, selection, onSelect }: { block: PricingBlock; currency: Currency; values: Record<string, string>; selection: Selection; onSelect: (s: Selection) => void }) {
  const t = totals([b], selection), by = new Map(t.lines.map((l) => [l.id, l])), problem = selectionProblem([b], Object.fromEntries(b.items.map((i) => [i.id, selection[i.id]!])));
  const set = (i: PriceItem, p: Partial<Selection[string]>) => onSelect({ ...selection, ...(i.choice && p.on ? Object.fromEntries(b.items.filter((x) => x.choice === i.choice).map((x) => [x.id, { ...selection[x.id]!, on: false }])) : {}), [i.id]: { ...selection[i.id]!, ...p } });
  return (
    <div className="my-4">
      {b.title && <h3>{fillVariables(b.title, values)}</h3>}
      <ul className="!m-0 !list-none space-y-2 !p-0">{b.items.map((i) => {
        const l = by.get(i.id)!, p = priceLine(i, l, currency, values), pick = i.optional || !!i.choice, Tag = pick ? 'label' : 'div';
        return (
          <li key={i.id} className={cn('rounded-2xl border p-4 transition-[background-color,border-color] duration-200', l.on ? 'bg-panel' : 'bg-tile', pick && l.on && 'border-[color:var(--pp-accent)]')}>
            <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
              <Tag className={cn('flex min-w-0 flex-1 basis-52 gap-3', pick && 'cursor-pointer')}>
                {pick && <input type={i.choice ? 'radio' : 'checkbox'} name={i.choice ? `${b.id}:${i.choice}` : undefined} checked={l.on} onChange={(e) => set(i, { on: e.target.checked })} className="mt-1 size-5 shrink-0" style={{ accentColor: 'var(--pp-accent)' }} />}
                <span className="min-w-0"><strong className="block">{p.name}</strong>{p.description && <span className="pp-quiet block">{p.description}</span>}<span className="pp-quiet block">{i.choice ? `Option for ${i.choice}` : i.optional ? 'Optional' : ''}{pick && p.notes ? ' · ' : ''}{p.notes}</span></span>
              </Tag>
              <div className="ml-auto flex items-center gap-4 text-right">
                <div className="text-[.9em] text-menu">{i.editable ? <span className="flex items-center gap-2"><HundredthsInput aria-label={`Quantity of ${p.name}`} disabled={!l.on} min={i.min} max={i.max} value={l.quantity} onValue={(quantity) => set(i, { quantity })} className="w-20" /><span>{i.unit} × {p.price}</span></span> : <span>{p.quantity} × {p.price}</span>}{i.editable && <span className="block text-xs">{qty(i.min)} to {qty(i.max)}</span>}</div>
                <strong className={cn('min-w-20 tabular-nums', !l.on && 'text-muted-foreground line-through')}>{p.net}</strong>
              </div>
            </div>
          </li>
        );
      })}</ul>
      {problem && <p role="alert" className="!mt-3 text-destructive">{problem}</p>}
      <table className="pp-sums" aria-live="polite"><tbody>{sumRows(t, currency).map((r) => <tr key={r.label} className={r.strong ? 'pp-total' : undefined}><td>{r.label}</td><td className="pp-num"><span key={r.value} className="inline-block animate-enter">{r.value}</span></td></tr>)}</tbody></table>
    </div>
  );
}
