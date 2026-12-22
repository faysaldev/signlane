import { describe, expect, it } from 'vitest';
import { type Block, blockHtml, plainDoc, type PricingBlock } from './index';

const item = (id: string, name: string, more: object = {}) => ({ id, productId: null, name, description: '', unit: '', price: 1000, quantity: 100, listPrice: null, tiers: [], discount: 0, tax: 0, every: 'once' as const, optional: false, choice: '', on: true, editable: false, min: 100, max: 500, ...more });
const A = '00000000-0000-4000-8000-000000000001', B = '00000000-0000-4000-8000-000000000002', C = '00000000-0000-4000-8000-000000000003';
const table = { id: C, type: 'pricing', title: '', discount: 0, items: [item(A, 'Design', { editable: true, unit: 'days' }), item(B, 'Photos', { optional: true, on: false })] } as PricingBlock;
const html = (b: Block, selection?: Record<string, { on: boolean; quantity: number }>) => blockHtml(b, { variables: { who: '<b>Eve</b>' }, assets: {}, currency: 'USD', selection });

describe('a price table as text', () => {
  it('shows an offer with everything the client can still choose', () => { const h = html(table); expect(h).toContain('Photos'); expect(h).toContain('Optional'); expect(h).toContain('$10.00, not in the total'); expect(h).toContain('1 to 5 days possible'); });
  it('shows only what was agreed once choices are made', () => { const h = html(table, { [A]: { on: true, quantity: 200 }, [B]: { on: false, quantity: 100 } }); expect(h).not.toContain('Photos'); expect(h).not.toContain('possible'); expect(h).toContain('$20.00'); });
  it('leaves out an empty table', () => expect(html({ ...table, items: [] })).toBe(''));
  it('never lets a variable add HTML', () => expect(html({ id: A, type: 'text', doc: plainDoc('Hi {{who}}') })).not.toContain('<b>'));
});
