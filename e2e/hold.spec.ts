import { test } from '@playwright/test';
import { existsSync } from 'node:fs';
test('hold', async () => { test.setTimeout(0); while (!existsSync('/tmp/claude-1000/s/844780529233/scratchpad/stop')) await new Promise((r) => setTimeout(r, 500)); });
