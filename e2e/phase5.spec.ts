import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContextOptions, devices, expect, type Page, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { account, pdf, signPath, someone, settled } from './helpers';

const ORIGIN = process.env.E2E_URL ?? 'http://localhost:3210', BASE = { baseURL: ORIGIN }, H = { Origin: ORIGIN }, OUTSIDE = 'http://127.0.0.1:12120', SHOP = 'http://localhost:12122';
const DESKTOP: BrowserContextOptions = { ...BASE, viewport: { width: 1440, height: 900 } }, PHONE: BrowserContextOptions = { ...BASE, ...devices['Pixel 7'], viewport: { width: 390, height: 844 } };
const problems: string[] = [];
const watch = (p: Page) => { p.on('pageerror', (e) => problems.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/status of (4\d\d|503)|frame-ancestors|ERR_INTERNET_DISCONNECTED/.test(m.text())) problems.push(m.text()); }); return p; };
const open = async (b: Browser, o: BrowserContextOptions = DESKTOP) => watch(await (await b.newContext(o)).newPage());
test.beforeEach(() => { problems.length = 0; });
test.afterEach(() => { expect(problems).toEqual([]); });
const shot = async (page: Page, name: string, fullPage = false) => { await page.waitForTimeout(700); await page.screenshot({ path: `e2e/shots/p5-${name}.png`, fullPage }); };
async function check(page: Page, name: string) {
  await page.waitForTimeout(700); await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect.soft(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.html.slice(0, 200) + ' ' + n.any.map((a) => a.message)).slice(0, 3)}`)).toEqual([]);
  // The page frame scrolls inside itself, so its own width counts too.
  expect.soft(await page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('main, [role="group"][tabindex="0"], [role="dialog"]')].map((e) => e.scrollWidth - e.clientWidth))), `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}
async function call<T = { id: string }>(page: Page, method: string, path: string, data: object = {}, headers: Record<string, string> = H): Promise<T> {
  const r = await page.request.fetch(`/api${path}`, { method, headers, ...(method === 'GET' ? {} : { data }) });
  expect(r.ok(), `${method} ${path} ${r.ok() ? '' : await r.text()}`).toBe(true);
  return (await r.body()).length ? r.json() : (undefined as T);
}
const sql = (q: string) => execFileSync('docker', ['exec', 'esign-postgres-1', 'psql', '-U', 'esign', '-d', 'esign_test', '-v', 'ON_ERROR_STOP=1', '-Atc', q]).toString().trim();
const enterprise = (email: string) => sql(`UPDATE "Subscription" SET plan = 'ENTERPRISE', status = 'active' WHERE "workspaceId" IN (SELECT m."workspaceId" FROM "Member" m JOIN "User" u ON u.id = m."userId" WHERE u.email = '${email}')`);
const set = (key: string, value: unknown) => fetch(`${OUTSIDE}/__set`, { method: 'POST', body: JSON.stringify({ key, value }) });
const heard = async (q: string) => (await (await fetch(`${OUTSIDE}/__log?q=${encodeURIComponent(q)}`)).json()) as { path: string; body: string }[];
/** A document of its own, so its AI answer cannot mix with another test's. */
async function ownPdf() { const { PDFDocument } = await import('pdf-lib'), d = await PDFDocument.create(), p = d.addPage([595, 842]); ['Lease agreement', `Reference ${randomUUID()}`, 'The rent is 900 pounds a month.', 'It ends on 31 March 2028.', 'Signed: ______________________'].forEach((l, i) => p.drawText(l, { x: 50, y: 780 - i * 40, size: 14 })); return Buffer.from(await d.save()); }
async function upload(page: Page, bytes: Buffer, name = 'Lease.pdf') { const r = await page.request.post('/api/documents', { headers: H, multipart: { file: { name, mimeType: 'application/pdf', buffer: bytes } } }); expect(r.ok()).toBe(true); return ((await r.json()) as { id: string }).id; }
const SCOPES = ['documents:write', 'documents:read', 'envelopes:read', 'envelopes:write', 'envelopes:send', 'signing:embed', 'templates:read'];
async function key(page: Page, test = false) { return { Authorization: `Bearer ${(await call<{ key: string }>(page, 'POST', '/developers/keys', { name: 'Shop', scopes: SCOPES, test })).key}` }; }
interface V1 { id: string; status: string; people: { id: string; email: string }[] }
async function sent(page: Page, k: Record<string, string>, person: object = {}, more: object = {}) {
  const up = await page.request.post('/api/v1/documents', { headers: k, multipart: { file: { name: 'Lease.pdf', mimeType: 'application/pdf', buffer: await pdf() } } }), { id } = (await up.json()) as { id: string };
  return call<V1>(page, 'POST', '/v1/envelopes', { title: 'Harbour lease', documentIds: [id], send: true, people: [{ name: 'Nora Lindqvist', email: someone(), fields: [{ type: 'SIGNATURE', page: 1, xPct: 10, yPct: 30, wPct: 30, hPct: 7 }], ...person }], ...more }, k);
}
const box = (page: Page) => page.getByRole('dialog');

test('developers: a key, a webhook, its deliveries and allowed sites', async ({ browser }) => {
  const page = await open(browser); await account(page);
  await page.goto('/developers'); await expect(page.getByText('No keys yet.')).toBeVisible();
  await check(page, 'developers, empty');
  await page.getByRole('button', { name: 'New key' }).click();
  await box(page).getByRole('button', { name: 'Make key' }).click();
  await expect(box(page).getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
  await box(page).getByLabel('Name').fill('Our website'); await check(page, 'new key'); await shot(page, 'new-key');
  await box(page).getByRole('button', { name: 'Make key' }).click();
  const value = box(page).getByText(/^esk_test_/).or(box(page).locator('input[value^="esk_test_"]')); await expect(value.first()).toBeVisible();
  const secret = (await value.first().evaluate((e) => (e as HTMLInputElement).value || e.textContent))!.trim();
  await shot(page, 'secret'); await check(page, 'secret');
  expect((await page.request.get('/api/v1/account', { headers: { Authorization: `Bearer ${secret}` } })).ok()).toBe(true);
  await page.keyboard.press('Escape'); await box(page).getByRole('button').last().click().catch(() => {});
  await expect(box(page)).toHaveCount(0);
  await expect(page.getByText('Our website')).toBeVisible(); expect(await page.content()).not.toContain(secret);

  const hook = `${OUTSIDE}/hook/${randomUUID()}`; await set(new URL(hook).pathname, [500]);
  await page.getByRole('button', { name: 'New webhook' }).click();
  await box(page).getByLabel('Address').fill('https://10.0.0.8/x'); await box(page).getByRole('button', { name: 'Add webhook' }).click();
  await expect(box(page).getByRole('alert').or(box(page).locator('.text-destructive')).first()).toBeVisible(); // inside addresses are refused
  await box(page).getByLabel('Address').fill(hook); await box(page).getByLabel('An envelope is sent').check(); await box(page).getByRole('button', { name: 'Add webhook' }).click();
  await expect(box(page).getByText('We cannot show it again')).toBeVisible(); await box(page).getByRole('button').last().click(); await page.keyboard.press('Escape');
  await sent(page, await key(page));
  await page.reload();
  await page.getByRole('button', { name: `Deliveries to ${hook}` }).click();
  const row = box(page).getByRole('group').or(box(page).locator('details')).first(); await expect(row).toContainText('Waiting', { timeout: 15_000 }); await row.locator('summary').click();
  await expect(row).toContainText('answer 500'); await shot(page, 'deliveries'); await check(page, 'deliveries');
  await row.getByRole('button', { name: 'Send again' }).click(); await expect(row).toContainText('Arrived', { timeout: 15_000 });
  await page.keyboard.press('Escape');
  await page.getByLabel('Address of your site').fill('shop'); await page.getByRole('button', { name: 'Allow site' }).click(); await expect(page.locator('#origin-note')).toBeVisible();
  await page.getByLabel('Address of your site').fill('https://shop.example'); await page.getByRole('button', { name: 'Allow site' }).click();
  await expect(page.getByRole('button', { name: 'Remove https://shop.example' })).toBeVisible();
  await shot(page, 'developers', true); await check(page, 'developers');
  await page.getByRole('button', { name: 'Revoke Our website' }).click(); await page.getByRole('button', { name: 'Revoke key' }).click(); await expect(page.getByText('Our website')).toHaveCount(0);
  expect((await page.request.get('/api/v1/account', { headers: { Authorization: `Bearer ${secret}` } })).status()).toBe(401);
});

test('signing inside another site works only where it is allowed', async ({ browser }) => {
  const page = await open(browser); await account(page);
  await call(page, 'PATCH', '/admin/settings', { embedOrigins: [SHOP] });
  const k = await key(page), env = await sent(page, k), link = async () => (await call<{ url: string }>(page, 'POST', `/v1/envelopes/${env.id}/people/${env.people[0]!.id}/signing-url`, { origin: SHOP }, k)).url;
  const url = await link(), shop = await open(browser, { viewport: { width: 1200, height: 900 } });
  await shop.goto(`${SHOP}/?src=${encodeURIComponent(url)}`);
  const f = shop.frameLocator('iframe');
  await f.getByLabel(/I agree/).check(); await shot(shop, 'embedded-start');
  await f.getByRole('button', { name: /^(Start|Continue)/ }).click();
  await f.locator('[data-page="1"] canvas').waitFor();
  await f.getByRole('button', { name: /Signature/ }).first().click();
  const pad = (await f.getByLabel('Drawing area').boundingBox())!;
  await shop.mouse.move(pad.x + 60, pad.y + 110); await shop.mouse.down(); for (let i = 1; i <= 30; i++) await shop.mouse.move(pad.x + 60 + i * 8, pad.y + 90 + Math.sin(i / 2) * 35); await shop.mouse.up();
  await f.getByRole('button', { name: /^Save signature$/ }).click();
  await f.getByRole('button', { name: /^Finish/ }).first().click();
  await expect(shop.locator('#log')).toContainText(`${ORIGIN} signed;`); await shot(shop, 'embedded-done');
  await expect.poll(async () => (await call<V1>(page, 'GET', `/v1/envelopes/${env.id}`, {}, k)).status).toBe('COMPLETED');
  // The same page on a site that is not on the list.
  const other = await browser.newPage(); await other.goto(`${SHOP.replace('localhost', '127.0.0.1')}/?src=${encodeURIComponent(await link().catch(() => url))}`); await other.waitForTimeout(1500);
  expect(await other.frames()[1]!.locator('body').innerText().catch(() => '')).not.toContain('Harbour lease');
  // Normal pages never load in a frame.
  await other.goto(`${SHOP}/?src=${encodeURIComponent(`${ORIGIN}/login`)}`); await other.waitForTimeout(800); expect(await other.frames()[1]!.getByRole('button', { name: 'Log in' }).count().catch(() => 0)).toBe(0);
});

test('preparing an envelope inside another site', async ({ browser }) => {
  const page = await open(browser); await account(page); await call(page, 'PATCH', '/admin/settings', { embedOrigins: [SHOP] });
  const k = await key(page), env = await sent(page, k, { fields: [] }, { send: false });
  const { url } = await call<{ url: string }>(page, 'POST', `/v1/envelopes/${env.id}/edit-url`, { origin: SHOP }, k), shop = await open(browser, { viewport: { width: 1300, height: 900 } });
  await shop.goto(`${SHOP}/?src=${encodeURIComponent(url)}`);
  const f = shop.frameLocator('iframe'); await expect(f.getByLabel('Name of person 1')).toHaveValue('Nora Lindqvist'); await shot(shop, 'embedded-editor');
  await expect(shop.locator('#log')).toContainText('ready;');
  await expect(f.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
});

test('a signer reads and signs in Spanish, on a phone, with the keyboard', async ({ browser }) => {
  const page = await open(browser); await account(page);
  const env = await sent(page, await key(page), { language: 'es' }), p = await open(browser, PHONE);
  await p.goto(await signPath(env.people[0]!.email, /./)); await expect(p.locator('html')).toHaveAttribute('lang', 'es'); await shot(p, 'signing-es'); await check(p, 'signing, Spanish');
  const picker = p.getByRole('combobox').first();
  for (const l of ['fr', 'de', 'pt']) { await picker.selectOption(l); await expect(p.locator('html')).toHaveAttribute('lang', l); await check(p, `signing, ${l}`); }
  await picker.selectOption('en'); await expect(p.locator('html')).toHaveAttribute('lang', 'en');
  // From here only the keyboard: agree, start, sign by typing, finish.
  await p.getByLabel(/I agree/).focus(); await p.keyboard.press('Space');
  await p.getByRole('button', { name: /^(Start|Continue)/ }).focus(); await p.keyboard.press('Enter');
  await p.locator('[data-page="1"] canvas').waitFor(); await check(p, 'signing desk');
  await p.getByRole('button', { name: /Signature/ }).first().focus(); await p.keyboard.press('Enter');
  await p.getByRole('tab', { name: 'Type' }).focus(); await p.keyboard.press('Enter'); await check(p, 'signature, typed');
  await p.getByRole('button', { name: /^Save signature$/ }).focus(); await p.keyboard.press('Enter');
  await p.getByRole('button', { name: /^Finish/ }).first().focus(); await p.keyboard.press('Enter');
  await expect.poll(async () => sql(`SELECT status FROM "Recipient" WHERE id = '${env.people[0]!.id}'`)).toBe('COMPLETED'); await check(p, 'signing, done');
});

test('AI: nothing changes until a person accepts', async ({ browser }) => {
  const page = await open(browser); await account(page);
  const bytes = await ownPdf(), id = await upload(page, bytes), answer = (data: object) => set(`ai:${createHash('sha256').update(bytes).digest('hex')}`, { data });
  await page.goto(`/documents/${id}`); await page.locator('[data-page="1"] canvas').waitFor(); await expect(page.getByRole('button', { name: /^Ask AI/ })).toHaveCount(0);
  await page.goto('/settings'); await page.getByText('Use AI', { exact: true }).click(); await shot(page, 'settings', true); await check(page, 'settings');
  await answer({ people: ['Tenant'], fields: [{ type: 'SIGNATURE', person: 0, label: 'Tenant signature', required: true, page: 1, xPct: 20, yPct: 22, wPct: 35, hPct: 5 }, { type: 'DATE', person: 0, label: '', required: true, page: 1, xPct: 60, yPct: 22, wPct: 20, hPct: 4 }] });
  await page.goto(`/documents/${id}`); await page.locator('[data-page="1"] canvas').waitFor();
  await page.getByRole('button', { name: /^Ask AI/ }).click(); await shot(page, 'ai-start'); await check(page, 'AI, start');
  await box(page).getByRole('button', { name: 'Find fields' }).click();
  await expect(box(page).getByText('2 places found')).toBeVisible({ timeout: 15_000 }); await shot(page, 'ai-fields'); await check(page, 'AI, fields');
  expect(await call<{ fields: object[] }>(page, 'GET', `/documents/${id}`)).toMatchObject({ fields: [] }); await expect(page.locator('[data-field]')).toHaveCount(0);
  await box(page).getByRole('button', { name: 'Add 2 fields' }).click(); await expect(page.locator('[data-field]')).toHaveCount(2); await shot(page, 'ai-added');
  await expect.poll(async () => (await call<{ fields: object[] }>(page, 'GET', `/documents/${id}`)).fields.length).toBe(2);

  await answer({ risks: [{ title: 'Rent can rise at any time', level: 'high', why: 'There is no limit on how much.', ask: 'Can we agree on a yearly maximum?', quote: 'The rent is 900 pounds a month', page: 1 }, { title: 'Made up', level: 'low', why: 'Not there.', ask: '', quote: 'The tenant pays for the roof', page: 1 }] });
  await page.getByRole('button', { name: /^Ask AI/ }).click(); await box(page).getByRole('button', { name: 'Points to check' }).click(); await box(page).getByRole('button', { name: 'Check the clauses' }).click();
  await expect(box(page).getByText('Page 1: “The rent is 900 pounds a month”')).toBeVisible({ timeout: 15_000 }); await expect(box(page).getByText('We could not find these words')).toBeVisible(); await shot(page, 'ai-risks'); await check(page, 'AI, risks');
  await page.setViewportSize({ width: 390, height: 844 }); await shot(page, 'ai-risks-phone'); await check(page, 'AI on a phone');
});

test('AI drafts a proposal that a person then uses', async ({ browser }) => {
  const page = await open(browser); await account(page); await call(page, 'PATCH', '/admin/settings', { aiEnabled: true });
  const mark = `Dental website ${randomUUID().slice(0, 8)}`; await set(`ai-text:${mark}`, { data: { title: 'A new website for Bright Dental', sections: [{ heading: 'What we will do', paragraphs: ['We design and build your site.'], bullets: ['Online booking', 'A year of support'] }], lines: [{ product: 1, quantity: 1, discount: 40, optional: false }] } });
  await page.goto('/proposals'); await page.getByRole('button', { name: 'Draft with AI' }).click(); await box(page).getByLabel('What is it about?').fill(`${mark} with online booking for two locations`); await box(page).getByRole('button', { name: 'Write a draft' }).click();
  await expect(box(page).getByRole('heading', { name: 'A new website for Bright Dental' })).toBeVisible({ timeout: 15_000 }); await shot(page, 'ai-draft'); await check(page, 'AI, draft');
  expect((await call<{ items: object[] }>(page, 'GET', '/proposals')).items).toHaveLength(0);
  await box(page).getByRole('button', { name: 'Use this draft' }).click(); await expect(page).toHaveURL(/\/proposals\/[0-9a-f-]{36}/); await expect(page.getByText('Online booking')).toBeVisible(); await shot(page, 'ai-proposal');
});

test('an automation is built, runs, and shows its history', async ({ browser }) => {
  const page = await open(browser); await account(page);
  await page.goto('/automations'); await expect(page.getByText('Keep signed contracts')).toBeVisible(); await shot(page, 'automations-empty'); await check(page, 'automations, empty');
  await page.getByRole('button', { name: 'New automation' }).click(); await box(page).getByRole('button', { name: 'Save automation' }).click(); await expect(box(page).locator('.text-destructive').first()).toBeVisible(); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Tell me when someone declines/ }).click(); await box(page).getByLabel('When this happens').selectOption('envelope.sent');
  await box(page).getByRole('button', { name: 'Only if' }).click(); await box(page).getByLabel('Value of condition 1').fill('harbour'); await shot(page, 'automation'); await check(page, 'automation');
  await box(page).getByRole('button', { name: 'Save automation' }).click(); await expect(page.getByText('Has not run yet')).toBeVisible();
  const k = await key(page); await sent(page, k); await sent(page, k, {}, { title: 'Something else' });
  await expect(async () => { await page.reload(); await expect(page.getByText('Ran 1 time')).toBeVisible({ timeout: 1500 }); }).toPass({ timeout: 20_000 });
  await page.getByRole('button', { name: /^History of/ }).click(); await expect(box(page).getByText('Harbour lease')).toBeVisible(); await expect(box(page).getByText('Done')).toBeVisible(); await shot(page, 'automation-history'); await check(page, 'automation history');
  await page.setViewportSize({ width: 390, height: 844 }); await page.keyboard.press('Escape'); await shot(page, 'automations-phone'); await check(page, 'automations on a phone');
});

test('Google Drive connects, and a file comes in', async ({ browser }) => {
  const page = await open(browser); await account(page); await set('file', (await pdf()).toString('base64'));
  await page.route('https://accounts.google.com/**', (r) => { const u = new URL(r.request().url()); return r.fulfill({ status: 302, headers: { location: `${u.searchParams.get('redirect_uri')}?code=c1&state=${u.searchParams.get('state')}` } }); });
  await page.goto('/integrations'); await expect(page.getByRole('button', { name: 'Connect Google Drive' })).toBeVisible(); await shot(page, 'integrations'); await check(page, 'integrations');
  await page.getByRole('button', { name: 'Connect Google Drive' }).click(); await expect(page.getByText('team@drive.test')).toBeVisible();
  await page.goto('/documents'); await page.getByRole('button', { name: 'From Google Drive' }).click(); await shot(page, 'cloud'); await check(page, 'cloud files'); await box(page).getByRole('button', { name: /Lease/ }).click(); await expect(page).toHaveURL(/\/documents\/[0-9a-f-]{36}/); await page.locator('[data-page="1"] canvas').waitFor();
  await page.goto('/integrations'); await page.getByRole('button', { name: 'Disconnect Google Drive' }).click(); await page.getByRole('button', { name: 'Disconnect', exact: true }).click(); await expect(page.getByRole('button', { name: 'Connect Google Drive' })).toBeVisible();
});

test('a link by text message, with a code by text message', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser); await account(page); const id = await upload(page, await pdf()), env = await call(page, 'POST', '/envelopes', { documentId: id }), phone = `+1415${String(Math.floor(1e6 + Math.random() * 8e6))}`;
  await page.goto(`/envelopes/${env.id}`); await page.getByLabel('Name of person 1').fill('Nora Lindqvist'); await page.getByLabel('Email of person 1').fill(someone());
  await page.getByRole('button', { name: 'More options for person 1' }).click(); await page.getByText('Ask for a code by text message').click(); await page.getByLabel('Send the link by').selectOption('SMS'); await page.getByLabel('Language of their emails and page').selectOption('fr');
  await page.getByLabel('Mobile number').fill('12'); await expect(page.getByText('Start with + and the country code')).toBeVisible(); await page.getByLabel('Mobile number').fill(phone);
  await expect(page.getByText('All changes saved')).toBeVisible(); await shot(page, 'person-options', true); await check(page, 'person options');
  await page.getByRole('button', { name: 'Next', exact: true }).click(); await page.locator('[data-page="1"] canvas').waitFor(); await page.getByRole('button', { name: 'Signature', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click(); await expect(page.getByText(/Text message/)).toBeVisible(); await shot(page, 'review-options'); await page.getByRole('button', { name: /^Send/ }).last().click();
  const digits = encodeURIComponent(phone); let text = ''; await expect.poll(async () => (text = new URLSearchParams((await heard(digits)).at(-1)?.body ?? '').get('Body') ?? ''), { timeout: 30_000 }).toMatch(/\/sign\//);
  const p = await open(browser, PHONE); await p.goto(/https?:\/\/\S+/.exec(text)![0]); await expect(p.locator('html')).toHaveAttribute('lang', 'fr'); await expect(p.getByText(phone.slice(-4))).toBeVisible(); await check(p, 'text code'); await shot(p, 'text-code');
  await p.getByRole('button', { name: /code/i }).first().click(); let code = ''; await expect.poll(async () => (code = /(?<![\w-])\d{6}(?![\w-])/.exec(new URLSearchParams((await heard(digits)).at(-1)!.body).get('Body')!)?.[0] ?? ''), { timeout: 15_000 }).toMatch(/^\d{6}$/);
  await p.getByRole('textbox').first().fill(code); await p.keyboard.press('Enter'); await expect(p.getByRole('checkbox').first()).toBeVisible();
});

test('security: domain, single sign on, directory, and the two factor rule', async ({ browser }) => {
  const page = await open(browser), email = await account(page); await page.goto('/settings/security'); await expect(page.getByText(/(is|are) not in your plan/)).toBeVisible(); await check(page, 'security, Business');
  enterprise(email); const domain = `t-${randomUUID().slice(0, 8)}.example`; await page.reload();
  await page.getByRole('button', { name: 'Add domain' }).click(); await box(page).getByLabel('Domain', { exact: true }).fill(domain); await check(page, 'add domain'); await box(page).getByRole('button', { name: 'Add domain' }).click();
  await expect(page.getByText('Waiting for records')).toBeVisible(); await page.getByRole('button', { name: `Check records of ${domain}` }).click(); await expect(page.getByRole('listitem').filter({ hasText: /record|found/i }).first()).toBeVisible();
  const { items } = await call<{ items: { records: { type: string; name: string; value: string }[] }[] }>(page, 'GET', '/admin/domains'), r = items[0]!.records[0]!;
  const { readFileSync, writeFileSync } = await import('node:fs'); writeFileSync('/tmp/esign-e2e-dns.json', JSON.stringify({ ...JSON.parse(readFileSync('/tmp/esign-e2e-dns.json', 'utf8')), [`${r.type} ${r.name}`]: [r.value] }));
  await page.getByRole('button', { name: `Check records of ${domain}` }).click(); await expect(page.getByText('Confirmed', { exact: true })).toBeVisible();
  await page.getByLabel('Issuer address').fill('http://127.0.0.1:12121'); await page.getByLabel('Client id').fill('app'); await page.getByLabel('Client secret').fill('stand-in-client-secret'); await page.getByRole('button', { name: 'Save connection' }).click();
  const sam = `sam@${domain}`; await fetch(`http://127.0.0.1:12121/as/${encodeURIComponent(sam)}`);
  await page.getByRole('button', { name: 'Test it' }).click(); await expect(page.getByText('Passed')).toBeVisible({ timeout: 15_000 }); await page.getByText('Offer single sign on').click(); await expect(page.getByText('Everyone except the owner has to use it')).toBeVisible();
  await page.getByRole('button', { name: 'Turn on' }).click(); await expect(box(page).getByText('Token for your directory')).toBeVisible(); await box(page).getByRole('button').last().click(); await page.keyboard.press('Escape');
  await shot(page, 'security', true); await check(page, 'security');
  // A new colleague logs in through the provider and gets an account.
  const s = await open(browser); await s.goto('/login'); await s.getByRole('button', { name: /single sign on/i }).or(s.getByRole('link', { name: /single sign on/i })).click(); await check(s, 'login, single sign on'); await shot(s, 'login-sso'); await s.getByLabel(/email/i).fill(sam); await s.keyboard.press('Enter');
  await expect(s).toHaveURL(/\/dashboard/, { timeout: 15_000 });
  // The rule for two factor login stops them at the door.
  await page.getByText('Two factor login for everyone').waitFor();
  const [b, invited] = [await open(browser), 'Priya Raman'], theirs = await account(b, invited); await call(page, 'POST', '/team/invites', { email: theirs, role: 'MEMBER' });
  let token = ''; await expect.poll(async () => { const { messages } = await (await fetch(`http://localhost:8026/api/v1/search?query=${encodeURIComponent(`to:"${theirs}" subject:"invited you"`)}`)).json(); return messages[0] ? (token = /invite#token=([\w-]+)/.exec((await (await fetch(`http://localhost:8026/api/v1/message/${messages[0].ID}`)).json()).Text)![1]!) : ''; }).not.toBe(''); await call(b, 'POST', '/invites/accept', { token });
  sql(`INSERT INTO "WorkspaceSettings" ("workspaceId", "requireTwoFactor", "updatedAt") SELECT "workspaceId", true, now() FROM "Member" m JOIN "User" u ON u.id = m."userId" WHERE u.email = '${email}' ON CONFLICT ("workspaceId") DO UPDATE SET "requireTwoFactor" = true`.replace(', "updatedAt"', '').replace(', now()', ''));
  await b.goto('/dashboard'); await expect(b.getByRole('heading', { name: 'One more step' })).toBeVisible(); await shot(b, 'gate'); await check(b, 'gate'); await b.setViewportSize({ width: 390, height: 844 }); await check(b, 'gate on a phone');
});

test('data: export, retention, legal hold, team history, workspaces and closing', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser), email = await account(page); enterprise(email); const env = await sent(page, await key(page));
  await page.goto('/settings/data'); await page.getByRole('button', { name: 'Make an export' }).click(); await expect(page.getByRole('button', { name: /Download/ }).first()).toBeVisible({ timeout: 25_000 });
  await page.getByRole('combobox', { name: 'Keep documents for' }).selectOption('2555'); await expect(page.getByRole('button', { name: 'Use this rule' })).toBeVisible(); await page.getByRole('button', { name: 'Not now' }).click(); await expect(page.getByRole('combobox', { name: 'Keep documents for' })).toHaveValue('');
  await page.getByRole('combobox', { name: 'Keep documents for' }).selectOption('2555'); await page.getByRole('button', { name: 'Use this rule' }).click(); await expect(page.getByRole('combobox', { name: 'Keep documents for' })).toHaveValue('2555');
  await page.getByText('Legal hold on the whole team').click(); await expect(page.getByText('Nothing can be deleted now.')).toBeVisible(); await shot(page, 'data', true); await check(page, 'data');
  await page.goto('/settings/log'); await expect(page.getByRole('main').getByText(/hold/i).first()).toBeVisible(); await shot(page, 'log', true); await check(page, 'log'); await page.setViewportSize({ width: 390, height: 844 }); await check(page, 'log on a phone'); await shot(page, 'log-phone'); await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/envelopes/${env.id}`); await page.getByRole('button', { name: 'More actions' }).click(); await page.getByRole('menuitem', { name: /hold/i }).click(); await expect(page.getByText('On hold', { exact: true })).toBeVisible(); await shot(page, 'hold'); await check(page, 'envelope on hold');
  await page.getByRole('button', { name: /Maya Collins/ }).first().click(); await page.getByRole('menuitem', { name: 'New workspace' }).click(); await box(page).getByLabel('Name').fill('Second studio'); await box(page).getByRole('button', { name: 'Make workspace' }).click();
  await expect.poll(async () => (await call<{ workspace: { name: string } }>(page, 'GET', '/me')).workspace.name).toBe('Second studio');
  await page.goto('/settings/data'); await page.getByRole('button', { name: 'Delete workspace' }).click(); await page.getByLabel('Type Second studio').fill('Second studio'); await page.getByLabel('Password').fill('correct horse battery'); await page.getByRole('button', { name: 'Delete in 14 days' }).click();
  await expect(page.getByText(/Second studio will be deleted on/)).toBeVisible(); await shot(page, 'closing'); await check(page, 'closing'); await page.getByRole('button', { name: 'Keep it' }).click(); await expect(page.getByText(/will be deleted on/)).toHaveCount(0);
});

test('new pages on a phone, with reduced motion, and the installable app', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser, { ...PHONE, reducedMotion: 'reduce' }), email = await account(page); enterprise(email);
  for (const path of ['/developers', '/automations', '/integrations', '/settings', '/settings/security', '/settings/data', '/settings/log', '/sso', '/offline']) { await page.goto(path); await page.getByRole('heading', { level: 1 }).first().waitFor(); await check(page, `${path} on a phone`); await shot(page, `phone${path.replaceAll('/', '-')}`, true); }
  const m = await (await page.request.get('/manifest.webmanifest')).json(); expect(m).toMatchObject({ display: 'standalone' }); expect(m.icons.length).toBeGreaterThanOrEqual(2);
  for (const i of m.icons) expect((await page.request.get(i.src)).ok()).toBe(true);
  await page.goto('/dashboard'); await page.evaluate(async () => { await navigator.serviceWorker.ready; }); await page.reload(); await page.context().setOffline(true); await page.goto('/envelopes').catch(() => {}); await expect(page.getByText(/offline|no connection/i).first()).toBeVisible(); await page.context().setOffline(false);
  // Nothing about documents is kept on the device.
  expect(await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat())).not.toEqual(expect.arrayContaining([expect.stringContaining('/api/')]));
});
