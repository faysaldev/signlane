import { expect, test } from 'vitest';
import { BN } from './i18n-bn';
import { ROWS } from './i18n-text';
import { CONSENT_TEXT, fieldName, FIELD_TYPES, translate } from './index';

const holes = (t: string) => (t.match(/\{[a-z]+\}/g) ?? []).sort().join();
test('every sentence has all languages and keeps its values', () => {
  expect(new Set(ROWS.map((r) => r[0])).size).toBe(ROWS.length);
  for (const r of ROWS) for (const t of [...r, BN[r[0]] ?? '']) { expect(t.trim(), r[0]).not.toBe(''); expect(holes(t), t).toBe(holes(r[0])); }
});
test('Bangla has no sentence that is not used', () => { const used = new Set<string>(ROWS.map((r) => r[0])); expect(Object.keys(BN).filter((k) => !used.has(k))).toEqual([]); });
test('consent and field names are translated', () => {
  for (const t of [...CONSENT_TEXT, ...FIELD_TYPES.map(fieldName)]) expect(ROWS.some((r) => r[0] === t), t).toBe(true);
});
test('finds sentences the server already filled in', () => {
  expect(translate('es', 'Use at most 20 characters')).toBe('Use como máximo 20 caracteres');
  expect(translate('de', 'Please fill in Signature before you finish.')).toBe('Bitte füllen Sie Unterschrift aus, bevor Sie abschließen.');
  expect(translate('fr', 'From {sender}', { sender: '{title}' })).toBe('De {title}');
  expect(translate('bn', 'Use at most 20 characters')).toBe('সর্বোচ্চ 20টি অক্ষর ব্যবহার করুন');
  expect(translate('pt', 'Something nobody translated')).toBe('Something nobody translated');
});
