import { describe, expect, it } from 'vitest';
import { answerProblem, checkRules, missingFields, parseCsv, parseFormula, resolveFields, roundTo, type RuleField, textOn, toCsv } from './index';

const f = (id: string, type: RuleField['type'], over: Partial<RuleField> = {}): RuleField => ({ id, type, label: id, required: true, recipientId: 'a', options: {}, ...over });
const val = (v: Record<string, string>) => (id: string) => (id in v ? { value: v[id]!, signatureId: null } : undefined);
const value = (formula: string, v: Record<string, string> = {}, decimals = 2) => resolveFields([f('Qty', 'NUMBER'), f('Price', 'NUMBER'), f('T', 'FORMULA', { options: { formula, decimals } })], val(v)).get('T')!.value;

describe('formulas', () => {
  it.each([['2+3*4', '14.00'], ['(2+3)*4', '20.00'], ['-2*-3', '6.00'], ['10-4-3', '3.00'], ['8/4/2', '1.00'], ['ROUND(2.345, 2)', '2.35'], ['SUM(1,2,3)+max(4,5)', '11.00'], ['1/0', null]])('%s', (a, b) => expect(value(a)).toBe(b));
  it('uses fields by name, ignoring case', () => expect(value('[qty] * [PRICE]', { Qty: '3', Price: '19.99' })).toBe('59.97'));
  it('counts empty fields as zero', () => expect(value('[Qty]+1')).toBe('1.00'));
  it.each(['2+', '(1', 'foo', '1 2', '[A', 'constructor(1)', 'alert(1)', ''])('rejects %j', (t) => expect(() => parseFormula(t)).toThrow());
  it('survives very deep input', () => expect(() => parseFormula('('.repeat(499))).toThrow());
  it('rounds halves up, away from zero', () => expect([roundTo(1.005, 2), roundTo(-1.005, 2), roundTo(2.5, 0), roundTo(0.1 + 0.2, 2)]).toEqual([1.01, -1.01, 3, 0.3]));
});
describe('conditions', () => {
  const list = [f('Pet', 'CHECKBOX', { required: false }), f('Kind', 'TEXT', { options: { showIf: { fieldId: 'Pet', op: 'filled' } } }), f('Breed', 'TEXT', { options: { showIf: { fieldId: 'Kind', op: 'equals', value: 'dog' } } })];
  it('shows a field only when its condition holds, through several levels', () => {
    const seen = (v: Record<string, string>) => [...resolveFields(list, val(v))].filter(([, r]) => r.visible).map(([id]) => id);
    expect(seen({})).toEqual(['Pet']);
    expect(seen({ Pet: 'true', Kind: 'Dog' })).toEqual(['Pet', 'Kind', 'Breed']);
    expect(seen({ Kind: 'dog' })).toEqual(['Pet']); // a hidden answer does not count
  });
  it('does not ask for hidden fields', () => {
    expect(missingFields(list, val({}))).toEqual([]);
    expect(missingFields(list, val({ Pet: 'true' })).map((x) => x.id)).toEqual(['Kind']);
  });
  it('asks once per radio group', () => {
    const r = [f('Yes', 'RADIO', { options: { group: 'g' } }), f('No', 'RADIO', { options: { group: 'g' } })];
    expect(missingFields(r, val({})).length).toBe(1);
    expect(missingFields(r, val({ No: 'true' }))).toEqual([]);
  });
});
describe('checks before sending', () => {
  const owners = [{ id: 'a', name: 'A', step: 1 }, { id: 'b', name: 'B', step: 2 }];
  const problems = (l: RuleField[]) => checkRules(l, owners).map((p) => p.message);
  it('finds loops', () => expect(problems([f('X', 'FORMULA', { options: { formula: '[Y]' } }), f('Y', 'FORMULA', { options: { formula: '[X]' } })])).toEqual(['X depends on itself']));
  it('stops a field from depending on a later signer', () => {
    const l = [f('Late', 'NUMBER', { recipientId: 'b' }), f('T', 'FORMULA', { options: { formula: '[Late]' } })];
    expect(problems(l)[0]).toMatch(/filled in later/);
    expect(problems([{ ...l[0]!, recipientId: 'a' }, { ...l[1]!, recipientId: 'b' }])).toEqual([]);
  });
  it('finds missing names, options and choices', () => expect(problems([f('T', 'FORMULA', { options: { formula: '[Nope]' } }), f('D', 'DROPDOWN'), f('R', 'RADIO', { options: { group: 'g' } })]).length).toBe(3));
});
it('checks typed answers', () => {
  expect(answerProblem(f('n', 'NUMBER', { options: { min: 1, max: 9, decimals: 0 } }), '5')).toBeNull();
  for (const v of ['0', '10', '1.5', '1e3', 'NaN', 'abc']) expect(answerProblem(f('n', 'NUMBER', { options: { min: 1, max: 9, decimals: 0 } }), v)).toBeTruthy();
  expect(answerProblem(f('d', 'DROPDOWN', { options: { choices: ['A'] } }), 'B')).toBeTruthy();
  expect(answerProblem(f('t', 'TEXT', { options: { format: 'EMAIL' } }), 'a@b')).toBeTruthy();
});
describe('CSV', () => {
  it('reads quotes, commas, line breaks and semicolons', () => {
    expect(parseCsv('\uFEFFName,Email\r\n"Diaz, Ana","a@x.test"\n"say ""hi""\nthere",b\n\n')).toEqual([['Name', 'Email'], ['Diaz, Ana', 'a@x.test'], ['say "hi"\nthere', 'b']]);
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('writes cells that spreadsheets will not run', () => expect(toCsv([['=1+1', '-5', 'a,b', '@x']])).toBe('\uFEFF\'=1+1,-5,"a,b",\'@x\r\n'));
});
it('picks readable text for any brand colour', () => expect([textOn('#FFFFFF'), textOn('#1D4F8C'), textOn('#B4EF49')]).toEqual(['#0F0F0F', '#FFFFFF', '#0F0F0F']));
