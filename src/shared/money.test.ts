import { describe, expect, it } from 'vitest';
import * as s from './index';
const id = () => crypto.randomUUID();
const item = (o: Partial<s.PriceItem> & { price: number }): s.PriceItem => s.priceItem.parse({ id: id(), name: 'Item', quantity: 100, ...o });
const sums = (items: s.PriceItem[], discount = 0) => s.totals([{ items, discount }]).once;

describe('money', () => {
  it('reads and writes amounts without rounding errors', () => {
    expect(s.parseMoney('1,250.50', 'USD')).toBe(125050); expect(s.parseMoney('0.1', 'USD')).toBe(10); expect(s.parseMoney('500', 'JPY')).toBe(500);
    for (const bad of ['', '1.234', '-5', '1.5.2', 'abc', '1e5']) expect(s.parseMoney(bad, 'USD')).toBeNull();
    expect(s.parseMoney('5.5', 'JPY')).toBeNull(); expect(s.money(125050, 'USD')).toBe('$1,250.50'); expect(s.money(500, 'JPY')).toBe('¥500');
    for (const n of [0, 1, 99, 100, 123456]) expect(s.parseMoney(s.moneyInput(n, 'USD'), 'USD')).toBe(n);
  });
  it('works out quantity, discounts and tax in whole cents', () => {
    expect(sums([item({ price: 10_000, quantity: 150, discount: 1000, tax: 2000 })])).toEqual({ subtotal: 15_000, discount: 1500, tax: 2700, total: 16_200 });
    expect(sums([item({ price: 333 })], 5000)).toMatchObject({ discount: 167, total: 166 });
    expect(sums([item({ price: 1, quantity: 50 })]).total).toBe(1); // half a cent is rounded up
    expect(sums(Array.from({ length: 10 }, () => item({ price: 10, tax: 1900 }))).total).toBe(120);
  });
  it('always adds up, for thousands of random tables', () => {
    let seed = 7; const rnd = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    for (let k = 0; k < 3000; k++) {
      const items = Array.from({ length: 1 + rnd(8) }, () => item({ price: rnd(5_000_000), quantity: 1 + rnd(100_000), discount: rnd(10_001), tax: rnd(3000), every: (['once', 'month', 'year'] as const)[rnd(3)] })), t = s.totals([{ items, discount: rnd(10_001) }]);
      if (![t.once, t.month, t.year].every((x) => Object.values(x).every((v) => Number.isSafeInteger(v) && v >= 0) && x.subtotal - x.discount + x.tax === x.total)) throw new Error(JSON.stringify(t));
      for (const terms of [{ kind: 'FULL' }, { kind: 'DEPOSIT', share: (1 + rnd(99)) * 100, days: 30 }, { kind: 'INSTALMENTS', count: 2 + rnd(23) }] as s.PaymentTerms[]) expect(s.planPayments(t, terms, new Date()).filter((p) => p.kind === 'ONE_OFF').reduce((a, p) => a + p.amount, 0)).toBe(t.once.total);
    }
  });
  it('uses volume prices only while the price is the catalogue price', () => {
    const tiers = [{ from: 1000, price: 800 }, { from: 5000, price: 600 }];
    expect([100, 999, 1000, 5000].map((q) => s.unitPrice({ price: 1000, listPrice: 1000, tiers }, q))).toEqual([1000, 1000, 800, 600]);
    expect(s.unitPrice({ price: 900, listPrice: 1000, tiers }, 5000)).toBe(900);
  });
  it('checks what a client may choose', () => {
    const fixed = item({ price: 100 }), extra = item({ price: 50, optional: true, on: false }), a = item({ price: 10, choice: 'Plan', on: false }), b = item({ price: 20, choice: 'Plan', on: false }), seats = item({ price: 5, editable: true, min: 100, max: 1000 });
    const tables = [{ items: [fixed, extra, a, b, seats], discount: 0 }], start = s.defaultSelection(tables), pick = (o: s.Selection) => s.selectionProblem(tables, { ...start, ...o });
    expect(s.totals(tables).once.total).toBe(115); expect(pick({})).toBeNull();
    expect(pick({ [extra.id]: { on: true, quantity: 100 }, [a.id]: { on: false, quantity: 100 }, [b.id]: { on: true, quantity: 100 }, [seats.id]: { on: true, quantity: 700 } })).toBeNull();
    for (const bad of [{ [fixed.id]: { on: false, quantity: 100 } }, { [fixed.id]: { on: true, quantity: 1 } }, { [b.id]: { on: true, quantity: 100 } }, { [a.id]: { on: false, quantity: 100 } }, { [seats.id]: { on: true, quantity: 1001 } }, { [id()]: { on: true, quantity: 100 } }]) expect(pick(bad)).toBeTruthy();
  });
  it('looks at the most a client could choose when it checks limits', () => {
    expect(s.exposure([{ items: [item({ price: 10_000 }), item({ price: 90_000, optional: true, on: false }), item({ price: 1000, editable: true, max: 5000 })], discount: 0 }]).value).toBe(150_000);
    // A lower price than the catalogue is a discount too, and discounts add up.
    expect(s.exposure([{ items: [item({ price: 8000, listPrice: 10_000, discount: 1000 })], discount: 1000 }]).discount).toBe(3520);
    expect(s.exposure([{ items: [item({ price: 1, discount: 2001 })], discount: 0 }]).discount).toBe(2001);
  });
  it('plans payments by calendar month', () => {
    const t = s.totals([{ items: [item({ price: 10_000 }), item({ price: 500, every: 'month' })], discount: 0 }]);
    const p = s.planPayments(t, { kind: 'INSTALMENTS', count: 3 }, new Date('2027-01-31T10:00:00Z'));
    expect(p.map((x) => [x.amount, x.dueAt.toISOString().slice(0, 10), x.kind])).toEqual([[3334, '2027-01-31', 'ONE_OFF'], [3333, '2027-02-28', 'ONE_OFF'], [3333, '2027-03-31', 'ONE_OFF'], [500, '2027-01-31', 'SUBSCRIPTION']]);
  });
});
describe('proposal text', () => {
  const html = (doc: object, v = {}) => s.textHtml(s.richText.parse(doc) as never, v);
  it('never lets markup or unknown nodes through', () => {
    expect(html(s.plainDoc('<img src=x onerror=alert(1)> {{client.name}}'), { 'client.name': '<script>x</script>' })).toBe('<p>&#60;img src=x onerror=alert(1)&#62; &#60;script&#62;x&#60;/script&#62;</p>');
    const link = (href: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a', marks: [{ type: 'link', attrs: { href } }] }] }] });
    expect(html(link('https://example.com/"><b>'))).toContain('href="https://example.com/&#34;&#62;&#60;b&#62;"');
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', ' JAVASCRIPT:x']) expect(s.richText.safeParse(link(bad)).success).toBe(false);
    expect(s.richText.safeParse({ type: 'doc', content: [{ type: 'iframe' }] }).success).toBe(false);
  });
  it('fills variables and finds the empty ones', () => {
    const c = s.proposalContent.parse({ title: 'For {{client.name}}', blocks: [{ id: id(), type: 'text', doc: s.plainDoc('{{total}} {{ start_date }} {{nope}}') }] });
    expect(s.fillVariables('{{ a }}{{b}}{{constructor}}', { a: '1' })).toBe('1{{b}}{{constructor}}');
    expect(s.emptyVariables(c, { total: '5', 'client.name': '' })).toEqual(['client.name', 'start_date', 'nope']);
  });
  it('accepts only YouTube and Vimeo', () => {
    expect(s.videoOf('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3')).toEqual({ site: 'youtube', id: 'dQw4w9WgXcQ' }); expect(s.videoOf('https://youtu.be/dQw4w9WgXcQ')?.id).toBe('dQw4w9WgXcQ'); expect(s.videoOf('https://vimeo.com/123456789')?.site).toBe('vimeo');
    for (const bad of ['https://evil.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.com/embed/dQw4w9WgXcQ', 'http://youtu.be/dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ"onload=']) expect(s.videoOf(bad)).toBeNull();
  });
});
describe('calculator, embeds and invoice lines', () => {
  const calc = (formula: string, more: object = {}) => ({ id: id(), type: 'calculator', title: 'Savings', inputs: [{ id: id(), label: 'People', value: 1200, max: 10_000 }, { id: id(), label: 'Hours', value: 250, max: 4000 }], results: [{ label: 'Saved', formula, show: 'money' }], ...more });
  it('works out formulas, and nothing but formulas', () => {
    const v = { A: 12, B: 2.5, PRICE: 3000 };
    expect(s.runFormula('A × b * (52 - 4) ÷ 12', v)).toBe(120); expect(s.runFormula('-(A - 2) + 0.5', v)).toBe(-9.5); expect(s.runFormula('PRICE / (A*B*10)', v)).toBe(10);
    for (const bad of ['', 'A B', 'A +', '(A', 'A ** 2', 'alert(1)', 'constructor', '__proto__', 'A.x', '1e9', 'A / 0', 'A;B', '('.repeat(200)]) expect(s.runFormula(bad, v)).toBeNull();
    expect(s.blocks.safeParse([calc('A * B * 40')]).success).toBe(true);
    for (const bad of ['', 'A * C', 'A *']) expect(s.blocks.safeParse([calc(bad)]).success).toBe(false);
  });
  it('says the same in the page and in the PDF', () => {
    const [b] = s.blocks.parse([calc('A * B * 40 - PRICE')]) as [s.CalculatorBlock], prices = { PRICE: 199.99, MONTHLY: 0, YEARLY: 0 };
    expect(s.calculate(b, prices, 'EUR')).toEqual([{ label: 'Saved', value: '€1,000.01' }]);
    expect(s.blockHtml(b, { variables: {}, assets: {}, currency: 'EUR', prices })).toContain('€1,000.01');
    expect(s.calculate(b, prices, 'EUR', { [b.inputs[0]!.id]: 100 })[0]!.value).toBe('-€99.99');
  });
  it('shows only sites we know, with an address we build ourselves', () => {
    expect(s.embedOf('https://calendly.com/maya/intro?utm=1')?.src).toBe('https://calendly.com/maya/intro?embed_type=Inline');
    expect(s.embedOf('https://www.loom.com/share/0123456789abcdef0123456789abcdef?sid=x')?.src).toBe('https://www.loom.com/embed/0123456789abcdef0123456789abcdef');
    expect(s.embedOf('https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUv/edit#slide=1')?.src).toBe('https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUv/embed');
    for (const bad of ['http://calendly.com/maya', 'https://calendly.com.evil.example/maya', 'https://evil.example/calendly.com', 'https://a:b@calendly.com/maya', 'https://calendly.com:8443/maya', 'https://calendly.com/', 'https://docs.google.com/forms/d/1AbCdEfGhIjKlMnOpQrStUv', 'javascript:alert(1)']) expect(s.embedOf(bad)).toBeNull();
    expect(s.embedOf('https://calendly.com/maya/%2e%2e/x')?.src).toBe('https://calendly.com/x?embed_type=Inline');
  });
  it('makes invoice lines that add up to what was signed', () => {
    const items = [item({ name: 'Hours', price: 9999, quantity: 350, unit: 'h', discount: 1250, tax: 1900 }), item({ name: 'Care', price: 4999, every: 'month', tax: 1900 }), item({ name: 'Extra', optional: true, on: false, price: 777 })], tables = [{ items, discount: 333 }], picked = s.defaultSelection(tables), t = s.totals(tables, picked), out = s.invoiceLines(tables, picked);
    expect(out.reduce((a, l) => a + l.amount, 0)).toBe(t.once.total + t.month.total);
    expect(out.map((l) => l.text)).toEqual(['Hours, 3.5 h (12.5% off, 3.33% off everything)', 'Care, 1, first month (3.33% off everything)', 'Tax 19%']);
  });
});
