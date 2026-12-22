import { describe, expect, it } from 'vitest';
import { conditionsMet, fillText } from './index';

const met = (value: number, currency: string | undefined, limit: number) => conditionsMet([{ field: 'value', value: limit }], { title: 'x', value, currency } as Parameters<typeof conditionsMet>[1]);
describe('automation conditions', () => {
  // The limit is typed as money and stored with two decimals: 1000 is stored as 100000.
  it.each([['EUR', 99_999, false], ['EUR', 100_000, true], ['JPY', 999, false], ['JPY', 1000, true], [undefined, 100_000, true]] as const)('compares %s %i with a limit of 1000', (currency, value, yes) => expect(met(value, currency, 100_000)).toBe(yes));
  it('needs every condition', () => expect(conditionsMet([{ field: 'title', value: 'LEASE' }, { field: 'tag', value: 'rent' }], { title: 'Harbour lease', tags: [] } as unknown as Parameters<typeof conditionsMet>[1])).toBe(false));
  it('leaves unknown words in a text alone', () => expect(fillText('{{title}} {{constructor}}', { title: 'Lease' })).toBe('Lease {{constructor}}'));
});
