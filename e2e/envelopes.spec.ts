import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContextOptions, devices, expect, type Page, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { account, addPeople, drawSignature, pdf, placeFor, signPath, someone, uploadPdf, settled, sent } from './helpers';

const BASE = { baseURL: process.env.E2E_URL ?? 'http://localhost:3210' };
const DESKTOP: BrowserContextOptions = { ...BASE, viewport: { width: 1440, height: 900 } };
const PHONE: BrowserContextOptions = { ...BASE, ...devices['Pixel 7'] };
const open = async (b: Browser, o: BrowserContextOptions = DESKTOP) => (await b.newContext(o)).newPage();
const shot = async (page: Page, name: string) => { await page.waitForTimeout(700); await page.screenshot({ path: `e2e/shots/${name}.png` }); };
async function check(page: Page, name: string) {
  await page.waitForTimeout(600); await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect.soft(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target + ' ' + n.any.map((a) => a.message)).slice(0, 3)}`)).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}
async function startEnvelope(page: Page, name = 'Harbour lease.pdf') {
  await page.goto('/dashboard');
  await uploadPdf(page, await pdf([{ w: 595, h: 842 }, { w: 595, h: 842 }]), name);
  await page.getByRole('button', { name: 'Send to others' }).click();
  await expect(page).toHaveURL(/\/envelopes\//);
}
async function consent(page: Page) {
  await page.getByLabel('I agree to sign electronically').check();
  await page.getByRole('button', { name: 'Continue' }).click();
}

test('three people sign in order, on desktop and phone', async ({ browser }) => {
  test.setTimeout(120_000);
  const problems: string[] = [], watch = (p: Page) => { p.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); }); p.on('pageerror', (e) => problems.push(String(e))); return p; };
  const page = watch(await open(browser));
  await account(page);
  await startEnvelope(page);
  const [a, b, c] = [someone(), someone(), someone()];
  // Mistakes are explained before moving on
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText('Add at least one person who signs or approves.')).toBeVisible();
  await addPeople(page, [{ name: 'Priya Nair', email: a }, { name: 'Tom Okafor', email: 'tom@' }, { name: 'Lena Fischer', email: c }]);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText('Enter a valid email address')).toBeVisible();
  await page.getByLabel('Email of person 2').fill(b);
  await page.getByText('In a set order').click();
  await expect(page.getByLabel('Step of person 3')).toHaveValue('3');
  await expect(page.getByText('All changes saved')).toBeVisible();
  await shot(page, 'envelope-people'); await check(page, 'people step');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('[data-page="1"] canvas')).toBeVisible();
  await placeFor(page, 'Priya Nair', ['Signature', 'Text']);
  await page.getByLabel('Label').fill('Job title');
  await placeFor(page, 'Tom Okafor', ['Signature', 'Date']);
  await placeFor(page, 'Lena Fischer', ['Checkbox', 'Signature']);
  await expect(page.locator('[data-field]')).toHaveCount(6);
  await shot(page, 'envelope-fields'); await check(page, 'fields step');
  await page.getByRole('button', { name: 'Next', exact: true }).click(); // straight away, so the last change is still being saved
  await expect(page.getByText('2 fields')).toHaveCount(3);
  await page.getByLabel('Message (optional)').fill('Please sign before Friday.\nThank you');
  await shot(page, 'envelope-review'); await check(page, 'review step');
  await page.getByRole('button', { name: 'Send now' }).click(); await sent(page);
  await expect(page.getByText('Waiting for Priya Nair')).toBeVisible();

  // First person, on a phone
  const phone = watch(await open(browser, PHONE));
  await phone.goto(await signPath(a));
  await expect(phone.getByRole('heading', { name: 'Harbour lease' })).toBeVisible();
  expect(phone.url()).not.toContain('token');
  await expect(phone.locator('[data-page="1"] canvas')).toBeVisible();
  await shot(phone, 'sign-consent-phone'); await check(phone, 'consent on phone');
  await consent(phone);
  await phone.getByRole('button', { name: 'Start' }).click();
  await phone.getByRole('button', { name: 'Sign', exact: true }).click();
  await drawSignature(phone);
  await expect(phone.getByLabel('Job title', { exact: true })).toBeFocused();
  await phone.getByLabel('Job title', { exact: true }).fill('Director');
  await shot(phone, 'sign-field-phone'); await check(phone, 'signing on phone');
  await phone.reload(); // an accidental reload keeps the answers
  await expect(phone.getByRole('button', { name: 'Finish and sign' })).toBeVisible();
  await phone.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(phone.getByRole('heading', { name: 'Signed. Thank you' })).toBeVisible();
  await shot(phone, 'sign-done-phone'); await check(phone, 'done on phone');

  // The sender sees it without reloading
  await expect(page.getByText('Waiting for Tom Okafor')).toBeVisible({ timeout: 10_000 });
  await shot(page, 'envelope-track'); await check(page, 'tracking');

  const tom = watch(await open(browser));
  await tom.goto(await signPath(b));
  await consent(tom);
  await expect(tom.getByRole('img', { name: 'Job title: Director' })).toBeVisible();
  // Keyboard only
  await tom.getByRole('button', { name: 'Start' }).press('Enter');
  await tom.getByRole('button', { name: 'Sign', exact: true }).press('Enter');
  await tom.getByRole('tab', { name: 'Type' }).press('Enter');
  await tom.getByRole('button', { name: 'Save signature' }).press('Enter');
  await shot(tom, 'sign-desktop'); await check(tom, 'signing on desktop');
  await tom.getByRole('button', { name: 'Finish and sign' }).press('Enter');
  await expect(tom.getByRole('heading', { name: 'Signed. Thank you' })).toBeVisible();

  const lena = watch(await open(browser));
  await lena.goto(await signPath(c));
  // On a slow connection, a field pressed right after agreeing still opens
  await lena.route('**/consent', async (x) => { await new Promise((d) => setTimeout(d, 1500)); await x.continue(); });
  await consent(lena);
  await lena.locator('[data-field="SIGNATURE"]').click();
  await drawSignature(lena);
  await lena.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(lena.getByRole('heading', { name: 'Everyone is done' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  await shot(page, 'envelope-completed'); await check(page, 'completed');
  await page.goto('/dashboard');
  await expect(page.getByRole('button', { name: /Notifications, \d new/ })).toBeVisible();

  // The copy passes the public check, and one changed byte is noticed
  const wait = lena.waitForEvent('download');
  await lena.getByRole('button', { name: 'Download Harbour lease' }).click();
  const bytes = await readFile(await (await wait).path());
  await lena.goto('/verify');
  const give = (buffer: Buffer) => lena.getByLabel('PDF to check').setInputFiles({ name: 'copy.pdf', mimeType: 'application/pdf', buffer });
  await give(bytes);
  await expect(lena.getByRole('heading', { name: 'This PDF has not been changed' })).toBeVisible();
  await expect(lena.getByText(/signed by 3 people/)).toBeVisible();
  await shot(lena, 'verify'); await check(lena, 'verify');
  const bad = Buffer.from(bytes); bad[2000] = bad[2000]! ^ 1;
  await give(bad);
  await expect(lena.getByRole('heading', { name: 'This PDF was changed after signing' })).toBeVisible();
  await give(await pdf());
  await expect(lena.getByRole('heading', { name: 'We have no record of this PDF' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('email code, reassign, correct, decline, copy', async ({ browser }) => {
  test.setTimeout(90_000);
  const page = await open(browser);
  await account(page);
  await startEnvelope(page);
  const [a, b, typo] = [someone(), someone(), someone()];
  await addPeople(page, [{ name: 'Priya Nair', email: a }, { name: 'Tom Okafor', email: typo, role: 'APPROVER' }]);
  await page.getByRole('button', { name: 'More options for person 1' }).click();
  await page.getByText('Ask for an email code').click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await placeFor(page, 'Priya Nair', ['Signature']);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Send now' }).click(); await sent(page);
  await expect(page.getByText('Waiting for Priya Nair and Tom Okafor')).toBeVisible();

  const priya = await open(browser, PHONE), path = await signPath(a);
  await priya.goto(path);
  await expect(priya.getByRole('heading', { name: 'Confirm it is you' })).toBeVisible();
  await check(priya, 'email code');
  await priya.getByRole('button', { name: 'Email me a code' }).click();
  await priya.getByLabel('Code').fill('12');
  await priya.getByRole('button', { name: 'Continue' }).click();
  await expect(priya.getByText('Enter the 6 digit code')).toBeVisible();
  let code = '';
  await expect.poll(async () => { const { messages } = await (await fetch(`http://localhost:8026/api/v1/search?query=${encodeURIComponent(`to:"${a}"`)}`)).json(); code = /\b(\d{6})\b/.exec(messages.map((m: { Subject: string }) => m.Subject).join(' '))?.[1] ?? ''; return code; }).not.toBe('');
  await priya.getByLabel('Code').fill(code);
  await priya.getByRole('button', { name: 'Continue' }).click();
  await consent(priya);
  await priya.getByRole('button', { name: 'More actions' }).click();
  await priya.getByRole('menuitem', { name: 'Ask someone else' }).click();
  await priya.getByLabel('Their name').fill('Sam Reyes'); await priya.getByLabel('Their email').fill(b);
  await priya.getByRole('button', { name: 'Pass it on' }).click();
  await expect(priya.getByRole('heading', { name: 'You passed this on' })).toBeVisible();
  await priya.goto('/'); await priya.goto(path);
  await expect(priya.getByRole('heading', { name: 'You passed this on' })).toBeVisible();
  await check(priya, 'old link');

  await expect(page.getByText('Waiting for Sam Reyes and Tom Okafor')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Actions for Tom Okafor' }).click();
  await page.getByRole('menuitem', { name: 'Correct name or email' }).click();
  const right = someone();
  await page.getByLabel('Email').fill(right);
  await check(page, 'correct dialog');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const tom = await open(browser);
  // A made up address in the request must not end up in the record
  const [link, token] = (await signPath(right)).split('#token='), fake = { headers: { 'X-Forwarded-For': '203.0.113.66', Origin: BASE.baseURL } };
  expect((await tom.request.post(`/api${link}/open`, { ...fake, data: { token } })).ok()).toBe(true);
  expect((await tom.request.get(`/api${link}`, fake)).ok()).toBe(true);
  await expect(page.getByText('Opened', { exact: true }).nth(1)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('203.0.113.66')).toHaveCount(0);
  await tom.goto(link!);
  await consent(tom);
  await shot(tom, 'approve');
  await tom.getByRole('button', { name: 'Decline' }).click();
  await tom.getByLabel('Reason').fill('Wrong dates');
  await tom.getByRole('dialog').getByRole('button', { name: 'Decline' }).click();
  await expect(tom.getByRole('heading', { name: 'You declined this request' })).toBeVisible();
  await expect(page.getByText('Reason: Wrong dates')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Copy to a new draft' }).click();
  await expect(page.getByLabel('Name of person 1')).toHaveValue('Sam Reyes');
  await page.goto('/envelopes');
  await expect(page.getByRole('row')).toHaveCount(3);
  await shot(page, 'agreements'); await check(page, 'agreements');
});

test('inbox, several documents and scheduling', async ({ browser }) => {
  test.setTimeout(90_000);
  const [page, me] = [await open(browser), await open(browser, PHONE)];
  await account(page); const mine = await account(me, 'Noah Berg');
  await startEnvelope(page);
  await expect(page.getByRole('heading', { name: 'Documents' })).toBeVisible();
  await page.getByLabel('Choose a file').setInputFiles({ name: 'House rules.pdf', mimeType: 'application/pdf', buffer: await pdf() });
  await expect(page.getByText('House rules')).toBeVisible();
  await addPeople(page, [{ name: 'Noah Berg', email: mine }]);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await placeFor(page, 'Noah Berg', ['Signature']);
  await page.getByLabel('Document', { exact: true }).selectOption({ label: '2. House rules' });
  await expect(page.locator('[data-field]')).toHaveCount(0);
  await placeFor(page, 'Noah Berg', ['Signature']);
  await page.getByLabel('Document', { exact: true }).selectOption({ label: '1. Harbour lease' });
  await expect(page.locator('[data-field]')).toHaveCount(1); // the first document kept its field
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText('2 fields')).toBeVisible();
  await page.getByLabel('Send at a later time').check();
  const at = new Date(Date.now() + 3 * 86_400_000);
  await page.getByLabel('Send on').fill(new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)); await page.getByLabel('At', { exact: true }).fill('09:30');
  await page.getByRole('button', { name: 'Schedule' }).click();
  await expect(page.getByText(/Goes out/)).toBeVisible();
  await page.getByRole('button', { name: 'Edit instead' }).click();
  await page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Send now' }).click(); await sent(page);
  await expect(page.getByText('Waiting for Noah Berg')).toBeVisible();

  await me.goto('/inbox');
  await expect(me.getByRole('heading', { name: 'Harbour lease' })).toBeVisible();
  await shot(me, 'inbox-phone'); await check(me, 'inbox');
  await me.getByRole('button', { name: 'Sign Harbour lease' }).click();
  await consent(me);
  await me.getByRole('button', { name: 'Start' }).click();
  await me.getByRole('button', { name: 'Sign', exact: true }).click();
  await drawSignature(me);
  // The second document opens by itself, and the same signature is used
  await expect(me.getByRole('button', { name: 'House rules' })).toHaveAttribute('aria-pressed', 'true');
  await me.getByRole('button', { name: 'Sign', exact: true }).click();
  await me.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(me.getByRole('button', { name: 'Download House rules' })).toBeVisible({ timeout: 20_000 });
});
