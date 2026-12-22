import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// src/shared holds the rules both projects follow. Each project has its own copy, and the two must stay the same.
// After a change in esign-server/src/shared, run `pnpm shared:sync` in esign-client.
const mine = new URL('../src/shared/', import.meta.url), theirs = new URL('../../esign-server/src/shared/', import.meta.url);
const read = (dir: URL) => Object.fromEntries(readdirSync(dir).sort().map((f) => [f, readFileSync(new URL(f, dir), 'utf8')]));
test.skipIf(!existsSync(theirs))('src/shared is the same in both projects', () => {
  const [a, b] = [read(mine), read(theirs)];
  expect([...new Set([...Object.keys(a), ...Object.keys(b)])].filter((f) => a[f] !== b[f])).toEqual([]);
});
