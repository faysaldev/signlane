import { expect, test } from '@playwright/test';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { account, drawSignature, mailToken, PASSWORD, pdf, uploadPdf } from './helpers';

test('sign up, upload, place, sign and download', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(String(e)));
  const email = `e2e-${randomUUID()}@example.test`;
  await page.goto('/');
  await page.waitForTimeout(1500); // leave while the hero animation is running
  await page.getByRole('link', { name: 'Sign your first PDF' }).first().click();
  await page.getByLabel('Name').fill('Maya Collins');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Use at least 10 characters')).toBeVisible();
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();
  await page.goto(`/verify-email#token=${await mailToken(email)}`);
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await page.getByRole('link', { name: 'Log in' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Quick actions' })).toBeVisible();
  await expect(page.getByText('Your documents will live here')).toBeVisible();

  const original = await pdf([{ w: 595, h: 842 }, { w: 842, h: 595, rotation: 90 }]);
  await uploadPdf(page, original);
  // Drag a signature onto the page
  const sheet = (await page.locator('[data-page="1"]').boundingBox())!;
  const from = (await page.getByRole('button', { name: 'Signature', exact: true }).boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + 20); await page.mouse.down();
  await page.mouse.move(sheet.x + 200, sheet.y + 400, { steps: 8 }); await page.mouse.up();
  await drawSignature(page);
  const signature = page.locator('[data-field="SIGNATURE"]');
  await expect(signature.locator('img')).toBeVisible();
  // Click to add text and date
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.getByRole('region', { name: 'Field settings' }).getByLabel('Text', { exact: true }).fill('Zoë Ångström, Łódź');
  await page.getByRole('button', { name: 'Date', exact: true }).click();
  await page.getByRole('button', { name: 'Checkbox', exact: true }).click();
  await page.getByLabel('Checked').check();
  await page.keyboard.press('Escape');
  await page.locator('[data-page="1"]').click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(900); // autosave delay
  await expect(page.getByText('All changes saved')).toBeVisible();
  await page.screenshot({ path: 'e2e/shots/editor.png' });
  const clip = { x: sheet.x, y: sheet.y, width: sheet.width, height: 560 };
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('[data-ui]').forEach((e) => (e.style.visibility = 'hidden')));
  await page.screenshot({ path: 'e2e/shots/before.png', clip });

  // A reload keeps everything
  await page.reload();
  await expect(page.locator('[data-field]')).toHaveCount(4);
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByLabel(/^I agree to sign electronically/).check(); await page.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(page.getByRole('button', { name: 'Download signed PDF' })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-page="1"] canvas')).toBeVisible();
  await page.waitForTimeout(1300);
  await page.screenshot({ path: 'e2e/shots/signed.png' });
  const download = async (name: string) => { const d = page.waitForEvent('download'); await page.getByRole('button', { name }).click(); return d; };
  const signed = await download('Download signed PDF'), unsigned = await download('Original');
  expect(signed.suggestedFilename()).toBe('Consulting agreement (signed).pdf');
  const bytes = await readFile(await signed.path());
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
  expect(sha(await readFile(await unsigned.path()))).toBe(sha(original));
  expect(problems).toEqual([]);
});

test('move, resize, align, copy, undo and delete fields', async ({ page }) => {
  await account(page);
  await page.goto('/dashboard');
  await uploadPdf(page, await pdf());
  await page.getByRole('button', { name: 'Checkbox', exact: true }).click();
  const field = page.locator('[data-field="CHECKBOX"]');
  await page.waitForTimeout(400); // entry animation
  const start = (await field.first().boundingBox())!;
  const centre = { x: start.x + start.width / 2, y: start.y + start.height / 2 };
  await page.mouse.move(centre.x, centre.y); await page.mouse.down(); await page.mouse.move(centre.x + 100, centre.y + 60, { steps: 5 }); await page.mouse.up();
  // React paints just after the pointer event, so measure until it settles.
  const box = async () => (await field.first().boundingBox())!;
  const near = (get: (b: Awaited<ReturnType<typeof box>>) => number, want: number) => expect.poll(async () => Math.abs(get(await box()) - want)).toBeLessThan(1);
  await near((b) => b.x - start.x, 100); await near((b) => b.y - start.y, 60);
  const moved = await box();
  // It cannot leave the page
  const sheet = (await page.locator('[data-page="1"]').boundingBox())!;
  await page.mouse.move(moved.x + 8, moved.y + 8); await page.mouse.down(); await page.mouse.move(sheet.x + sheet.width + 30, moved.y, { steps: 5 }); await page.mouse.up();
  await near((b) => b.x + b.width, sheet.x + sheet.width);
  await page.keyboard.press('Control+z');
  await near((b) => b.x, moved.x);
  const h = (await page.locator('[data-handle="se"]').boundingBox())!;
  await page.mouse.move(h.x + 6, h.y + 6); await page.mouse.down(); await page.mouse.move(h.x + 46, h.y + 36, { steps: 4 }); await page.mouse.up();
  await near((b) => b.width, moved.width + 40);
  await page.getByRole('button', { name: 'Align left' }).click();
  await near((b) => b.x, sheet.x);
  await page.keyboard.press('Control+c'); await page.keyboard.press('Control+v');
  await expect(field).toHaveCount(2);
  await page.keyboard.press('Delete'); await expect(field).toHaveCount(1);
  await page.keyboard.press('Control+z'); await expect(field).toHaveCount(2);
  await page.keyboard.press('Control+Shift+z'); await expect(field).toHaveCount(1);
  // Leaving at once still saves, and coming back shows it
  await page.getByRole('button', { name: 'Date', exact: true }).click();
  await page.getByRole('link', { name: 'Back to overview' }).click();
  await page.getByRole('link', { name: 'Sign now' }).click();
  await expect(page.locator('[data-field]')).toHaveCount(2);
});

test('a typed signature can be saved in every style', async ({ page }) => {
  await account(page);
  await page.goto('/signatures');
  for (let i = 1; i <= 4; i++) {
    await page.getByRole('main').getByRole('button', { name: /signature/i }).first().click();
    await page.getByRole('tab', { name: 'Type' }).click();
    await page.getByRole('radio', { name: `Style ${i}` }).click();
    await page.getByRole('button', { name: 'Save signature' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('main').getByRole('img', { name: 'Signature', exact: true })).toHaveCount(i);
  }
});

test('two tabs cannot overwrite each other', async ({ page, context }) => {
  await account(page);
  await page.goto('/dashboard');
  await uploadPdf(page, await pdf());
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.locator('[data-page="1"] canvas')).toBeVisible();
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Date', exact: true }).click();
  expect((await saved).ok()).toBe(true);
  await other.getByRole('button', { name: 'Checkbox', exact: true }).click();
  await expect(other.getByText('Changed in another tab', { exact: true })).toBeVisible();
});

test('a 45 MB file passes through the web server, and bad files are explained', async ({ page }) => {
  await account(page);
  await page.goto('/dashboard');
  await page.getByLabel('Choose a file').setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  await expect(page.getByText('We cannot read this file')).toBeVisible();
  const path = 'test-results/big.pdf';
  await (await import('node:fs/promises')).mkdir('test-results', { recursive: true });
  await (await import('node:fs/promises')).writeFile(path, await pdf([{ w: 595, h: 842 }], 45 * 1024 * 1024));
  await page.getByLabel('Choose a file').setInputFiles(path);
  await expect(page.locator('[data-page="1"] canvas')).toBeVisible({ timeout: 40_000 });
});

test('edits still save after Finish is refused', async ({ page }) => {
  await account(page);
  await page.goto('/dashboard');
  await uploadPdf(page, await pdf());
  await page.getByRole('button', { name: 'Signature', exact: true }).click();
  await drawSignature(page);
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  const value = page.getByRole('region', { name: 'Field settings' }).getByLabel('Text', { exact: true });
  await value.fill('Party \u{1F389}');
  await page.waitForTimeout(1500); // everything is saved, so Finish has nothing left to save
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByLabel(/^I agree to sign electronically/).check(); await page.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT');
  await value.fill('Party');
  expect((await saved).ok()).toBe(true);
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(page.getByRole('button', { name: 'Download signed PDF' })).toBeVisible({ timeout: 20_000 });
});
