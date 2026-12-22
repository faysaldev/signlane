import { expect, test } from 'vitest';
import { ROWS } from '@/shared/i18n-text';

test('every sentence the signing pages show has a translation', async () => {
  const { readFileSync } = await import('node:fs'), root = new URL('../src/components/', import.meta.url);
  const files = ['sign/desk.tsx', 'sign/sign-screen.tsx', 'sign/language-picker.tsx', 'editor/pages.tsx', 'editor/field-view.tsx', 'editor/signature-dialog.tsx', 'ui/dialog.tsx'];
  const known = new Set(ROWS.map((r) => r[0])), missing: string[] = [];
  let found = 0;
  for (const f of files) for (const call of readFileSync(new URL(f, root), 'utf8').matchAll(/\bt\(((?:[^()']|'[^']*')*)/g)) for (const s of call[1]!.matchAll(/'([^']*)'/g)) {
    if (/^[A-Z]+$/.test(s[1]!) || !/[a-z]/i.test(s[1]!)) continue; // values that are compared, not shown
    found++; if (!known.has(s[1]!)) missing.push(`${f}: ${s[1]}`);
  }
  expect(found).toBeGreaterThan(80); expect(missing).toEqual([]);
});
