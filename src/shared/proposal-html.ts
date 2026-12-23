import { type Currency, money, percent, type PriceItem, qty, type Selection, type Totals, totals } from './money';
import { type CalcPrices, calculate } from './calc';
import { type Block, describeEmbed, describeVideo, fillVariables, type PricingBlock, type ProposalContent, tablesOf, type TextNode, type Theme } from './proposals';

/** Turns proposal content into HTML. The client's page and the PDF both use this, so they always say the same. */
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
type Values = Record<string, string>;
const MARKS: Record<string, string> = { bold: 'strong', italic: 'em', underline: 'u', strike: 's' };
const TAGS: Record<string, string> = { paragraph: 'p', bulletList: 'ul', listItem: 'li', blockquote: 'blockquote' };
function nodeHtml(n: TextNode, v: Values): string {
  if (n.type === 'text') return (n.marks ?? []).reduce((h, m) => (m.type === 'link' ? `<a href="${escapeHtml(m.attrs.href)}" target="_blank" rel="noopener noreferrer nofollow">${h}</a>` : `<${MARKS[m.type]}>${h}</${MARKS[m.type]}>`), escapeHtml(fillVariables(n.text ?? '', v)));
  if (n.type === 'hardBreak') return '<br>';
  if (n.type === 'horizontalRule') return '<hr>';
  const inner = (n.content ?? []).map((c) => nodeHtml(c, v)).join('');
  if (n.type === 'heading') { const l = (n.attrs?.level ?? 1) + 1; return `<h${l}>${inner}</h${l}>`; } // the title is the page's only h1
  if (n.type === 'orderedList') return `<ol${n.attrs?.start && n.attrs.start !== 1 ? ` start="${n.attrs.start}"` : ''}>${inner}</ol>`;
  const t = TAGS[n.type] ?? 'p';
  return `<${t}>${inner || (t === 'p' ? '<br>' : '')}</${t}>`;
}
export const textHtml = (doc: { content: TextNode[] }, v: Values) => doc.content.map((n) => nodeHtml(n, v)).join('');
export const EVERY = { once: '', month: 'per month', year: 'per year' } as const;

/** The words of a price line, shared by the interactive table and the printed one. */
export function priceLine(i: PriceItem, line: Totals['lines'][number], c: Currency, v: Values) {
  return { name: fillVariables(i.name, v), description: fillVariables(i.description, v), quantity: `${qty(line.quantity)}${i.unit ? ` ${i.unit}` : ''}`, price: money(line.price, c), notes: [i.every !== 'once' && EVERY[i.every], i.discount > 0 && `${percent(i.discount)} off`, i.tax > 0 && `plus ${percent(i.tax)} tax`].filter(Boolean).join(' · '), net: money(line.net, c) };
}
/** What a client can still decide about a line, in words. */
export function offerNote(i: PriceItem, on: boolean): string {
  return [i.choice ? `Option for ${i.choice}${on ? ', chosen' : ''}` : i.optional && `Optional${on ? ', included' : ''}`, i.editable && `${qty(i.min)} to ${qty(i.max)}${i.unit ? ` ${i.unit}` : ''} possible`].filter(Boolean).join(' · ');
}
export function sumRows(t: Totals, c: Currency): { label: string; value: string; strong: boolean }[] {
  const out: { label: string; value: string; strong: boolean }[] = [];
  for (const k of ['once', 'month', 'year'] as const) {
    const s = t[k], end = k === 'once' ? '' : ` ${EVERY[k]}`;
    if (!s.subtotal && (k !== 'once' || t.month.subtotal || t.year.subtotal)) continue;
    if (s.discount || s.tax) out.push({ label: `Subtotal${end}`, value: money(s.subtotal, c), strong: false });
    if (s.discount) out.push({ label: `Discount${end}`, value: `−${money(s.discount, c)}`, strong: false });
    if (s.tax) out.push({ label: `Tax${end}`, value: money(s.tax, c), strong: false });
    out.push({ label: `Total${end}`, value: money(s.total, c), strong: true });
  }
  return out;
}
/** With the client's final choices it shows what was agreed. Without them it is an offer, and shows every option too. */
function pricingHtml(b: PricingBlock, picked: Selection | undefined, c: Currency, v: Values): string {
  if (!b.items.length) return '';
  const t = totals([b], picked), by = new Map(t.lines.map((l) => [l.id, l]));
  const rows = b.items.filter((i) => !picked || by.get(i.id)!.on).map((i) => { const l = by.get(i.id)!, p = priceLine(i, l, c, v), offer = picked ? '' : offerNote(i, l.on); return `<tr><td><strong>${escapeHtml(p.name)}</strong>${p.description ? `<div class="pp-quiet">${escapeHtml(p.description)}</div>` : ''}${offer ? `<div class="pp-quiet">${escapeHtml(offer)}</div>` : ''}</td><td class="pp-num">${escapeHtml(p.quantity)}</td><td class="pp-num">${p.price}${p.notes ? `<div class="pp-quiet">${escapeHtml(p.notes)}</div>` : ''}</td><td class="pp-num">${l.on ? p.net : `<span class="pp-quiet">${p.net}, not in the total</span>`}</td></tr>`; });
  return `${b.title ? `<h3>${escapeHtml(fillVariables(b.title, v))}</h3>` : ''}<table class="pp-price"><thead><tr><th>Item</th><th class="pp-num">Quantity</th><th class="pp-num">Price</th><th class="pp-num">Amount</th></tr></thead><tbody>${rows.join('')}</tbody></table><table class="pp-sums"><tbody>${sumRows(t, c).map((s) => `<tr${s.strong ? ' class="pp-total"' : ''}><td>${s.label}</td><td class="pp-num">${s.value}</td></tr>`).join('')}</tbody></table>`;
}
export interface RenderOptions { variables: Values; assets: Record<string, string>; currency: Currency; selection?: Selection; /** For calculators that use the price. */ prices?: CalcPrices }
const NO_PRICES: CalcPrices = { PRICE: 0, MONTHLY: 0, YEARLY: 0 };
export const CALC_NOTE = 'An example with estimated numbers. It is not part of the agreement.';
export function blockHtml(b: Block, o: RenderOptions): string {
  switch (b.type) {
    case 'text': return textHtml(b.doc as { content: TextNode[] }, o.variables);
    case 'image': { if (!o.assets[b.assetId]) return ''; const img = `<img src="${escapeHtml(o.assets[b.assetId]!)}" alt="${escapeHtml(fillVariables(b.alt, o.variables))}" style="width:${b.width}%">`, caption = b.caption?.trim(); return caption ? `<figure class="pp-figure">${img}<figcaption>${escapeHtml(fillVariables(caption, o.variables))}</figcaption></figure>` : img; }
    case 'video': return b.url ? `<p class="pp-video"><a href="${escapeHtml(b.url)}" target="_blank" rel="noopener noreferrer nofollow">${escapeHtml(describeVideo(b, o.variables))}</a></p>` : '';
    case 'table': { const cell = (t: string, tag: string) => `<${tag}>${escapeHtml(fillVariables(t, o.variables)).replace(/\n/g, '<br>')}</${tag}>`; const [first, ...rest] = b.rows; return `<table class="pp-table">${b.header ? `<thead><tr>${first!.map((t) => cell(t, 'th')).join('')}</tr></thead>` : ''}<tbody>${(b.header ? rest : b.rows).map((r) => `<tr>${r.map((t) => cell(t, 'td')).join('')}</tr>`).join('')}</tbody></table>`; }
    case 'columns': return `<div class="pp-columns">${b.columns.map((c) => `<div>${c.map((x) => blockHtml(x, o)).join('')}</div>`).join('')}</div>`;
    case 'embed': return b.url ? `<p class="pp-video"><a href="${escapeHtml(b.url)}" target="_blank" rel="noopener noreferrer nofollow">${escapeHtml(describeEmbed(b, o.variables))}</a></p>` : '';
    // Printed with the numbers the sender filled in, which is also how the page starts.
    case 'calculator': { const t = (x: string) => escapeHtml(fillVariables(x, o.variables)); return `${b.title ? `<h3>${t(b.title)}</h3>` : ''}<table class="pp-table"><tbody>${b.inputs.map((i) => `<tr><td>${t(i.label)}</td><td class="pp-num">${new Intl.NumberFormat('en-US').format(i.value / 100)}${i.unit ? ` ${t(i.unit)}` : ''}</td></tr>`).join('')}${calculate(b, o.prices ?? NO_PRICES, o.currency).map((r) => `<tr class="pp-total"><td>${t(r.label)}</td><td class="pp-num">${r.value}</td></tr>`).join('')}</tbody></table><p class="pp-quiet">${CALC_NOTE}</p>`; }
    case 'pagebreak': return '<div class="pp-break"></div>';
    case 'pricing': return pricingHtml(b, o.selection, o.currency, o.variables);
  }
}
/** Values that come from the proposal itself. A client's choices can change the prices. */
export function variablesOf(c: Pick<ProposalContent, 'title' | 'client' | 'currency' | 'variables' | 'blocks'>, sender: { name: string; email: string; company: string }, dates: { today: Date; until: Date }, picked?: Selection): Values {
  const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return { ...c.variables, 'client.name': c.client.name, 'client.company': c.client.company, 'client.email': c.client.email, 'sender.name': sender.name, 'sender.email': sender.email, 'sender.company': sender.company, 'proposal.title': c.title, today: day(dates.today), valid_until: day(dates.until), ...priceVariables(c, picked) };
}
export function priceVariables(c: Pick<ProposalContent, 'currency' | 'blocks'>, picked?: Selection): Values { const t = totals(tablesOf(c), picked); return { total: money(t.once.total, c.currency), monthly: money(t.month.total, c.currency), yearly: money(t.year.total, c.currency) }; }

/** Scoped to .pp, so it can sit inside the app. `--pp-font` and `--pp-accent` come from the theme. */
export const PROPOSAL_CSS = `
.pp{font-family:var(--pp-font);font-size:var(--pp-size);line-height:1.6;color:#0f0f0f;overflow-wrap:break-word}
.pp h1,.pp h2,.pp h3,.pp h4{font-weight:500;line-height:1.25;text-wrap:balance;break-after:avoid}
.pp h1{font-size:2.4em;margin:0 0 .5em}.pp h2{font-size:1.75em;margin:1.2em 0 .5em;color:var(--pp-accent)}.pp h3{font-size:1.3em;margin:1.2em 0 .5em}.pp h4{font-size:1.1em;margin:1em 0 .4em}
.pp>:first-child>:first-child{margin-top:0}
.pp p{margin:0 0 .8em}.pp ul,.pp ol{margin:0 0 .8em;padding-left:1.4em}.pp ul{list-style:disc}.pp ol{list-style:decimal}.pp li>p{margin:0 0 .25em}
.pp strong{font-weight:600}.pp a{color:var(--pp-accent);text-decoration:underline}
.pp blockquote{margin:1em 0;padding:1em 1.25em;background:#f6f6f3;border-radius:14px}.pp blockquote p:last-child{margin:0}
.pp hr{border:0;border-top:1px solid #dededa;margin:1.6em 0}
.pp .pp-figure{margin:.6em 0 1.2em;break-inside:avoid}.pp .pp-figure img{margin:0}.pp .pp-figure figcaption{margin-top:.5em;font-size:.85em;opacity:.75}
.pp img{display:block;max-width:100%;height:auto;border-radius:14px;margin:.6em 0 1.2em;break-inside:avoid}
.pp table{width:100%;border-collapse:collapse;margin:.6em 0 1.2em;font-size:.93em}.pp th{text-align:left;font-weight:500;color:#50504b;background:#f5f5f5;padding:.7em .8em}.pp td{padding:.75em .8em;border-bottom:1px solid #e8e8e3;vertical-align:top}.pp tr{break-inside:avoid}
.pp .pp-num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.pp .pp-quiet{color:#6b6b66;font-size:.9em;white-space:normal}
.pp .pp-sums{width:min(100%,22em);margin-left:auto;break-inside:avoid}.pp .pp-sums td{border:0;padding:.3em .8em}.pp .pp-total td{font-weight:600;font-size:1.1em}
.pp .pp-columns{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:1.6em}
.pp .pp-video a{display:inline-block;padding:.8em 1.1em;border:1px solid #dededa;border-radius:12px;text-decoration:none}
`;
export const SIZES: Record<Theme['size'], string> = { compact: '14px', normal: '16px', large: '18px' };
