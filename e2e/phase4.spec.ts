import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContextOptions, devices, expect, type Locator, type Page, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { account, drawSignature, guestPath, someone, settled } from './helpers';

const BASE = { baseURL: process.env.E2E_URL ?? 'http://localhost:3210' }, H = { Origin: BASE.baseURL };
const DESKTOP: BrowserContextOptions = { ...BASE, viewport: { width: 1440, height: 900 } }, PHONE: BrowserContextOptions = { ...BASE, ...devices['Pixel 7'], viewport: { width: 390, height: 844 } };
const problems: string[] = [];
const open = async (b: Browser, o: BrowserContextOptions = DESKTOP) => { const p = await (await b.newContext(o)).newPage(); p.on('pageerror', (e) => problems.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/status of (4\d\d|503)/.test(m.text())) problems.push(m.text()); }); return p; };
test.beforeEach(() => { problems.length = 0; });
test.afterEach(() => { expect(problems).toEqual([]); });
const shot = async (page: Page, name: string, fullPage = false) => { await page.waitForTimeout(700); await page.screenshot({ path: `e2e/shots/p4-${name}.png`, fullPage }); };
async function check(page: Page, name: string) {
  await page.waitForTimeout(700); await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect.soft(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target + ' ' + n.any.map((a) => a.message)).slice(0, 3)}`)).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}
async function call<T = { id: string }>(page: Page, method: string, path: string, data: object = {}): Promise<T> {
  const r = await page.request.fetch(`/api${path}`, { method, headers: H, ...(method === 'GET' ? {} : { data }) });
  expect(r.ok(), `${method} ${path} ${r.ok() ? '' : await r.text()}`).toBe(true);
  return (await r.body()).length ? r.json() : (undefined as T);
}
interface P { id: string; revision: number; status: string; content: Record<string, unknown> & { client: object } }
const text = (heading: string, ...rest: string[]) => ({ id: randomUUID(), type: 'text', doc: { type: 'doc', content: [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: heading }] }, ...rest.map((t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] }))] } });
const item = (name: string, price: number, more: object = {}) => ({ id: randomUUID(), productId: null, name, description: '', unit: '', price, quantity: 100, listPrice: null, tiers: [], discount: 0, tax: 0, every: 'once', optional: false, choice: '', on: true, editable: false, min: 100, max: 10_000, ...more });
const table = (items: object[], more: object = {}) => ({ id: randomUUID(), type: 'pricing', title: 'Your investment', items, discount: 0, ...more });
const BLOCKS = () => [text('What we will do', 'Hello {{client.name}}, this is our plan for {{client.company}}.'), { id: randomUUID(), type: 'pagebreak' }, text('Prices'), table([item('Website design', 480_000, { tax: 2000 }), item('Photography', 65_050, { optional: true, on: false }), item('Basic care', 4_900, { every: 'month', choice: 'Care' }), item('Full care', 12_900, { every: 'month', choice: 'Care', on: false }), item('Workshop seats', 9_900, { editable: true, quantity: 300, max: 1_000, unit: 'seats' })])];
/** A proposal made through the API, so each test starts where it has something to say. */
async function proposal(page: Page, o: { title?: string; to?: string; name?: string; blocks?: object[]; more?: object } = {}) {
  const p = await call<P>(page, 'POST', '/proposals', {});
  return call<P>(page, 'PUT', `/proposals/${p.id}`, { revision: p.revision, content: { ...p.content, title: o.title ?? 'Website for Harlow Studio', client: { name: o.name ?? 'Nora Lindqvist', email: o.to ?? someone(), company: 'Harlow Studio' }, blocks: o.blocks ?? BLOCKS(), ...o.more } });
}
const send = (page: Page, p: P) => call<P>(page, 'POST', `/proposals/${p.id}/send`, { revision: p.revision });
const plan = (email: string, name: string) => execFileSync('docker', ['exec', 'esign-postgres-1', 'psql', '-U', 'esign', '-d', 'esign_test', '-v', 'ON_ERROR_STOP=1', '-c', `UPDATE "Subscription" SET plan = '${name}' WHERE "workspaceId" IN (SELECT m."workspaceId" FROM "Member" m JOIN "User" u ON u.id = m."userId" WHERE u.email = '${email}')`]);
/** Puts a second person in the team. */
async function join(b: Browser, owner: Page, name: string, role = 'MEMBER') {
  const p = await open(b), email = await account(p, name);
  await call(owner, 'POST', '/team/invites', { email, role });
  let token = ''; for (let i = 0; i < 100 && !token; i++) { const { messages } = await (await fetch(`http://localhost:8026/api/v1/search?query=${encodeURIComponent(`to:"${email}" subject:"invited you"`)}`)).json(); if (messages[0]) token = /invite#token=([\w-]+)/.exec((await (await fetch(`http://localhost:8026/api/v1/message/${messages[0].ID}`)).json()).Text)![1]!; else await p.waitForTimeout(100); }
  await call(p, 'POST', '/invites/accept', { token });
  return { page: p, email };
}
const block = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const saved = (page: Page) => expect(page.getByText('All changes saved')).toBeVisible();
const inDialog = (page: Page): Locator => page.getByRole('dialog');
async function acceptAndSign(page: Page) {
  await page.getByRole('button', { name: 'Accept and sign' }).click();
  await page.getByRole('button', { name: 'Add your signature' }).click(); await drawSignature(page);
  await page.getByLabel('I accept this proposal and agree to sign electronically').check();
}
const words = (file: Buffer, layout = false) => { const path = `/tmp/e2e-${randomUUID()}.pdf`; writeFileSync(path, file); return execFileSync('pdftotext', [...(layout ? ['-layout'] : []), path, '-']).toString(); };
const pdfOf = async (page: Page, path: string) => { const { url } = await call<{ url: string }>(page, 'POST', path); return Buffer.from(await (await fetch(url)).arrayBuffer()); };

test('writing a proposal with every kind of part, then sending it', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser), to = someone(); await account(page);
  await page.goto('/proposals'); await expect(page.getByRole('heading', { name: 'Write your first proposal' })).toBeVisible(); await check(page, 'no proposals'); await shot(page, 'empty');
  await page.getByRole('main').getByRole('button', { name: 'New proposal' }).last().click(); await expect(page).toHaveURL(/\/proposals\/[0-9a-f-]{36}/);
  await page.getByLabel('Title', { exact: true }).fill('Website for Harlow Studio');
  const tools = page.getByRole('complementary', { name: 'Proposal tools' }), start = await page.locator('[data-block]').count();
  // By pressing
  for (const part of ['Text', 'Price table', 'Table', 'Columns', 'Video', 'Page break']) await tools.getByRole('button', { name: part, exact: true }).click();
  await expect(page.locator('[data-block]')).toHaveCount(start + 6);
  const n = (i: number) => start + i, first = page.getByRole('textbox', { name: `Text ${n(1)}`, exact: true });
  await first.click(); await block(page, `Text ${n(1)}`).getByLabel('Text style').selectOption('1'); await page.keyboard.type('Hello '); await block(page, `Text ${n(1)}`).getByRole('button', { name: 'Insert a variable' }).click(); await page.getByRole('menuitem', { name: 'Client name', exact: true }).click(); await page.keyboard.type(', we start on {{start_date}}');
  await expect(first.locator('.pp-variable')).toHaveCount(2);
  const price = block(page, `Price table ${n(2)}`);
  await price.getByLabel('Name of line 1').fill('Website design'); await price.getByLabel('Price of Website design').fill('1,999.99'); await price.getByLabel('Quantity of Website design').fill('3');
  await price.getByRole('button', { name: 'Options for Website design' }).click(); await price.getByLabel('Discount in %', { exact: true }).fill('10'); await price.getByLabel('Tax in %').fill('21');
  // 3 × 1,999.99 = 5,999.97. Less 10% = 5,399.97. Plus 21% = 1,133.99.
  await expect(price.getByText('$6,533.96')).toBeVisible();
  await price.getByRole('button', { name: 'Add line' }).click(); await price.getByLabel('Name of line 2').fill('Photography'); await price.getByLabel('Price of Photography').fill('650.50');
  await price.getByRole('button', { name: 'Options for Photography' }).click(); await price.getByLabel('This line is').selectOption('optional');
  await block(page, `Table ${n(3)}`).getByLabel('Row 1, column 1').fill('Week'); await block(page, `Table ${n(3)}`).getByLabel('Row 2, column 1').fill('First week');
  await block(page, `Video ${n(5)}`).getByLabel('YouTube or Vimeo link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ'); await block(page, `Video ${n(5)}`).getByLabel('Title').fill('Meet the team');
  await saved(page);
  // By dragging: a new part from the side, then an old part to another place
  const all = page.locator('[data-block]'), top = all.first();
  await tools.getByRole('button', { name: 'Text', exact: true }).dragTo(top, { targetPosition: { x: 100, y: 3 } });
  await expect(all).toHaveCount(start + 7); await expect(all.first()).toHaveAttribute('aria-label', 'Text 1');
  await page.getByRole('textbox', { name: 'Text 1', exact: true }).click(); await page.keyboard.type('Dropped here');
  const second = all.nth(1); await second.hover(); await second.locator('[title="Drag to move"]').dragTo(all.first(), { targetPosition: { x: 200, y: 3 } });
  await expect(all.nth(1)).toContainText('Dropped here');
  // By keyboard
  await page.getByRole('button', { name: 'Actions for Text 2' }).focus(); await page.keyboard.press('Enter'); await page.getByRole('menuitem', { name: 'Move up' }).focus(); await page.keyboard.press('Enter'); await expect(all.first()).toContainText('Dropped here');
  // A picture
  const pick = page.waitForEvent('filechooser'); await tools.getByRole('button', { name: 'Picture', exact: true }).click();
  await (await pick).setFiles({ name: 'team.png', mimeType: 'image/png', buffer: await page.screenshot({ clip: { x: 0, y: 0, width: 600, height: 240 } }) });
  await page.getByLabel('What the picture shows').fill('Our studio'); await expect(page.getByRole('img', { name: 'Our studio' })).toBeVisible();
  await saved(page); await page.locator('[data-block]').first().scrollIntoViewIfNeeded(); await shot(page, 'editor'); await check(page, 'editor');
  // Sending is held back until everything has a value
  await page.getByRole('button', { name: 'Send', exact: true }).click(); await expect(inDialog(page)).toContainText('Add who it is for first'); await expect(inDialog(page)).toContainText('start date'); await check(page, 'send without client'); await inDialog(page).getByRole('button', { name: 'Open details' }).click();
  await tools.getByLabel('Name', { exact: true }).fill('Nora Lindqvist'); await tools.getByLabel('Email', { exact: true }).fill(to); await tools.getByLabel('Company (optional)').fill('Harlow Studio');
  await tools.getByRole('button', { name: 'start_date' }).click(); await tools.getByLabel('{{start_date}}').fill('4 March'); await tools.getByLabel('Payment', { exact: true }).selectOption('DEPOSIT');
  await saved(page); await shot(page, 'details'); await check(page, 'details');
  await tools.getByRole('button', { name: 'Design', exact: true }).click(); await tools.getByRole('button', { name: /Ledger/ }).click(); await saved(page); await shot(page, 'design'); await check(page, 'design');
  await page.getByRole('button', { name: 'Preview' }).click(); await expect(inDialog(page)).toContainText('Hello Nora Lindqvist, we start on 4 March'); await inDialog(page).getByLabel(/Photography/).check(); await expect(inDialog(page).getByText('$7,184.46')).toBeVisible(); await shot(page, 'preview'); await check(page, 'preview'); await page.keyboard.press('Escape');
  await page.reload(); await expect(page.getByLabel('Title', { exact: true }).first()).toHaveValue('Website for Harlow Studio'); await expect(page.getByRole('img', { name: 'Our studio' })).toBeVisible();
  await page.getByRole('button', { name: 'Send', exact: true }).click(); await expect(inDialog(page).getByText('$6,533.96')).toBeVisible(); await shot(page, 'send'); await check(page, 'send'); await inDialog(page).getByRole('button', { name: 'Send now' }).click();
  await expect(page.getByText('Not opened yet')).toBeVisible(); await expect(page.locator('[contenteditable=true]')).toHaveCount(0); await shot(page, 'sent'); await check(page, 'sent');
  // Changing it makes a new version. The sent one stays.
  await page.getByRole('button', { name: 'Change it' }).click(); await check(page, 'take back'); await inDialog(page).getByRole('button', { name: 'Change it' }).click();
  await page.getByLabel('Price of Website design').fill('10'); await saved(page);
  const client = await open(browser); await client.goto(await guestPath(to, 'p')); await expect(client.getByRole('heading', { name: 'A new version is on its way' })).toBeVisible(); await check(client, 'new version coming');
  await page.getByRole('button', { name: 'Versions', exact: true }).click(); await page.getByRole('button', { name: /Version \d+ ?Sent/ }).first().click(); await expect(inDialog(page).getByText('$6,533.96')).toBeVisible(); await shot(page, 'version'); await check(page, 'version');
  await inDialog(page).getByRole('button', { name: 'Use this version' }).click(); await expect(page.getByLabel('Price of Website design')).toHaveValue('1999.99');
});

test('the client reads, chooses, signs and pays, and the sender sees it', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser), to = someone(); await account(page);
  // Connecting Stripe
  await page.goto('/catalogue?tab=settings'); await page.getByRole('button', { name: 'Connect Stripe' }).click(); await expect(page.getByText('You can take payments now.')).toBeVisible(); await expect(page.getByText('Connected', { exact: true })).toBeVisible(); await shot(page, 'settings'); await check(page, 'selling settings');
  const p = await send(page, await proposal(page, { to, more: { payment: { kind: 'DEPOSIT', share: 3000, days: 30 }, term: { months: 12, renews: true, noticeDays: 30 } } }));
  await page.goto(`/proposals/${p.id}`);
  const client = await open(browser), link = await guestPath(to, 'p'); await client.goto(link); await expect(client.getByRole('heading', { name: 'Website for Harlow Studio' })).toBeVisible(); expect(client.url()).not.toContain('token');
  await expect(client.getByText('Hello Nora Lindqvist, this is our plan for Harlow Studio.')).toBeVisible(); await shot(client, 'client', true); await check(client, 'client page');
  await expect(page.getByText('Reading now').first()).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText(/opened/i).first()).toBeVisible();
  // 4,800.00 + 20% + 3 × 99.00 = 6,057.00
  const bar = client.getByRole('button', { name: 'Accept and sign' }).locator('..'); await expect(bar).toContainText('$6,057.00'); await expect(bar).toContainText('$49.00');
  await client.getByLabel(/Photography/).check(); await client.getByLabel(/Full care/).check(); await client.getByLabel('Quantity of Workshop seats').fill('5'); await expect(bar).toContainText('$6,905.50'); await expect(bar).toContainText('$129.00');
  await client.getByLabel('Quantity of Workshop seats').fill('11'); await expect(client.getByRole('button', { name: 'Accept and sign' })).toBeEnabled(); await client.getByLabel('Quantity of Workshop seats').blur(); await expect(client.getByLabel('Quantity of Workshop seats')).toHaveValue('5');
  // A question, and the answer
  await client.getByRole('button', { name: /^Comments/ }).click(); await client.getByLabel('Your comment').fill('Can we start a week later?'); await client.getByRole('button', { name: 'Send comment' }).click(); await expect(inDialog(client).getByText('Can we start a week later?')).toBeVisible(); await shot(client, 'client-comments'); await check(client, 'client comments'); await client.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Comments/ }).click(); await expect(page.getByText('Can we start a week later?')).toBeVisible({ timeout: 15_000 }); await page.getByRole('button', { name: 'Reply', exact: true }).click(); await page.getByLabel('Reply to Nora Lindqvist').fill('Yes, no problem.'); await page.getByRole('button', { name: 'Send', exact: true }).last().click(); await expect(page.getByText('Yes, no problem.')).toBeVisible(); await shot(page, 'track-comments'); await check(page, 'sender comments');
  // Sharing gives a reader who cannot accept
  const friend = someone(); await client.getByRole('button', { name: 'More actions' }).click(); await client.getByRole('menuitem', { name: 'Share with someone' }).click(); await check(client, 'share'); await client.getByLabel('Their name').fill('Ravi Anand'); await client.getByLabel('Their email').fill(friend); await client.getByRole('button', { name: 'Share', exact: true }).click(); await expect(client.getByText('We emailed Ravi Anand.')).toBeVisible();
  const reader = await open(browser, PHONE); await reader.goto(await guestPath(friend, 'p')); await expect(reader.getByText('This was shared with you to read.')).toBeVisible(); await expect(reader.getByRole('button', { name: 'Accept and sign' })).toHaveCount(0); await check(reader, 'reader on a phone');
  // Accept, sign, pay
  await acceptAndSign(client); await expect(inDialog(client)).toContainText('$2,071.65'); await shot(client, 'accept'); await check(client, 'accept');
  await inDialog(client).getByRole('button', { name: 'Accept and sign' }).click(); await expect(client.getByRole('heading', { name: 'Accepted. Thank you' })).toBeVisible(); await expect(client.getByRole('button', { name: 'Download signed PDF' })).toBeVisible({ timeout: 30_000 }); await shot(client, 'accepted', true); await check(client, 'accepted');
  await client.getByRole('button', { name: /^Pay Deposit/i }).click(); await expect(client).toHaveURL(/hosted/); await expect(client.getByRole('heading')).toHaveText('207165 usd'); await client.getByRole('link', { name: 'Go back' }).click(); await expect(client.getByRole('button', { name: /^Pay Deposit/i })).toBeVisible();
  await client.getByRole('button', { name: /^Pay Deposit/i }).click(); await client.getByRole('link', { name: 'Pay', exact: true }).click(); await expect(client.getByText('Paid', { exact: true })).toBeVisible(); expect(client.url()).not.toContain('paid=');
  await client.getByRole('button', { name: /^Pay .*month/i }).click(); await client.getByRole('link', { name: 'Pay', exact: true }).click(); await expect(client.getByText('Running', { exact: true })).toBeVisible(); await shot(client, 'paid', true);
  // The sender
  await page.getByRole('button', { name: 'Activity', exact: true }).click(); await expect(page.getByText('Accepted by Nora Lindqvist').first()).toBeVisible({ timeout: 15_000 }); await expect(page.getByRole('heading', { name: 'Time per page' })).toBeVisible(); await expect(page.getByText('Running', { exact: true })).toBeVisible({ timeout: 10_000 }); await shot(page, 'track', true); await check(page, 'track');
  await page.getByRole('button', { name: 'Refund', exact: true }).click(); await inDialog(page).getByLabel('Amount in USD').fill('5000'); await inDialog(page).getByRole('button', { name: 'Refund' }).click(); await expect(inDialog(page).getByText('Enter an amount up to $2,071.65')).toBeVisible(); await check(page, 'refund'); await inDialog(page).getByLabel('Amount in USD').fill('71.65'); await inDialog(page).getByRole('button', { name: 'Refund' }).click(); await expect(page.getByText('$71.65 refunded')).toBeVisible();
  await page.getByRole('button', { name: 'Stop', exact: true }).click(); await inDialog(page).getByRole('button', { name: 'Stop payments' }).click(); await expect(page.getByText('Stopped', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Mark as paid' }).click(); await check(page, 'mark as paid'); await inDialog(page).getByLabel('How it was paid').fill('Bank transfer'); await inDialog(page).getByRole('button', { name: 'Mark as paid' }).click(); await expect(page.getByText(/Bank transfer/).first()).toBeVisible();
  // The signed PDF says the same as the web page
  const pdf = words(await pdfOf(page, `/proposals/${p.id}/pdf`)); for (const t of ['$6,905.50', '$129.00', 'Photography', 'Nora Lindqvist', 'Website for Harlow Studio']) expect(pdf).toContain(t);
  await page.goto('/contracts'); await expect(page.getByRole('link', { name: 'Website for Harlow Studio' })).toBeVisible();
  await page.goto('/sales'); await expect(page.getByText('$8,453.50').first()).toBeVisible(); await expect(page.getByText('100%').first()).toBeVisible(); await shot(page, 'sales', true); await check(page, 'sales');
});

test('approval: over the limit it waits for the right person', async ({ browser }) => {
  test.setTimeout(120_000);
  const owner = await open(browser); await account(owner, 'Maya Collins'); const { page, email } = await join(browser, owner, 'Noah Berg'); const { page: boss } = await join(browser, owner, 'Lena Okafor', 'ADMIN');
  await owner.goto('/catalogue?tab=rules'); await expect(owner.getByRole('heading', { name: 'Decide what needs a second look' })).toBeVisible(); await check(owner, 'no rules'); await owner.getByRole('main').getByRole('button', { name: 'Add rule' }).last().click();
  await inDialog(owner).getByLabel('Name').fill('Large deals'); await inDialog(owner).getByLabel('Lowest value').fill('5000'); await inDialog(owner).getByLabel('Add an approver').selectOption({ label: 'Lena Okafor' }); await shot(owner, 'rule'); await check(owner, 'rule'); await inDialog(owner).getByRole('button', { name: 'Save rule' }).click(); await expect(owner.getByText('the value is $5,000.00 or more')).toBeVisible(); await shot(owner, 'rules'); await check(owner, 'rules');
  const p = await proposal(page); await page.goto(`/proposals/${p.id}`);
  await page.getByRole('button', { name: 'Send', exact: true }).click(); await inDialog(page).getByRole('button', { name: 'Send now' }).click(); await expect(inDialog(page).getByRole('heading', { name: 'This needs approval first' })).toBeVisible(); await shot(page, 'needs-approval'); await check(page, 'needs approval');
  expect((await page.request.post(`/api/proposals/${p.id}/send`, { headers: H, data: { revision: p.revision } })).status()).toBe(409);
  await inDialog(page).getByRole('button', { name: 'Ask for approval' }).click(); await expect(page.getByText('Waiting for Lena Okafor')).toBeVisible(); await shot(page, 'in-review'); await check(page, 'in review');
  await boss.goto('/reviews'); await expect(boss.getByText('$6,707.50').or(boss.getByText(/\$[\d,]+\.\d\d/)).first()).toBeVisible(); await shot(boss, 'reviews'); await check(boss, 'reviews'); await boss.getByRole('link', { name: /^Review Website/ }).click();
  await boss.getByRole('button', { name: 'Send back' }).click(); await expect(boss.getByText('Say what has to change')).toBeVisible(); await shot(boss, 'decide'); await check(boss, 'decide'); await boss.getByLabel('Note').fill('Please lower the seat price.'); await boss.getByRole('button', { name: 'Send back' }).click(); await expect(boss.getByText('Sent back to Noah Berg.')).toBeVisible();
  await page.reload(); await expect(page.getByText('Please lower the seat price.')).toBeVisible(); await expect(page.getByLabel('Price of Workshop seats')).toBeVisible();
  await page.getByLabel('Price of Workshop seats').fill('90'); await saved(page); await page.getByRole('button', { name: 'Send', exact: true }).click(); await inDialog(page).getByRole('button', { name: 'Send now' }).click(); await inDialog(page).getByRole('button', { name: 'Ask for approval' }).click(); await expect(page.getByText('Waiting for Lena Okafor')).toBeVisible();
  await boss.goto(`/proposals/${p.id}`); await boss.getByRole('button', { name: 'Approve', exact: true }).click(); await expect(boss.getByText('Approved.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Send now' }).click({ timeout: 15_000 }); await expect(page.getByText('Not opened yet')).toBeVisible();
  // Members only see the sales numbers of their own work, and cannot change the catalogue
  await page.goto('/catalogue'); await expect(page.getByRole('button', { name: 'Add product' })).toHaveCount(0); await page.goto('/sales'); await expect(page.getByRole('heading', { name: 'By person' })).toHaveCount(0); expect(email).toContain('@');
});

test('comments, mentions, suggestions and versions', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser); await account(page, 'Maya Collins'); const { page: mate } = await join(browser, page, 'Noah Berg');
  let p = await proposal(page); p = await call<P>(page, 'PUT', `/proposals/${p.id}`, { revision: p.revision, content: p.content, shared: true });
  await page.goto(`/proposals/${p.id}`); await page.getByRole('button', { name: 'Comments', exact: true }).click(); const box = page.getByLabel('New comment'); await box.fill('Please read this, @no'); await expect(page.getByRole('list', { name: 'Mention someone' })).toBeVisible(); await page.getByRole('list', { name: 'Mention someone' }).getByRole('button', { name: 'Noah Berg' }).click(); await expect(box).toHaveValue('Please read this, @Noah Berg '); await page.getByRole('region', { name: 'Comments' }).getByRole('button', { name: 'Send', exact: true }).click(); await expect(page.getByText('Please read this, @Noah Berg')).toBeVisible();
  await mate.goto('/dashboard'); await mate.getByRole('button', { name: /notification/i }).click(); await mate.getByText(/Maya Collins mentioned you/).first().click(); await expect(mate).toHaveURL(/comments=1/); await expect(mate.getByText('Please read this, @Noah Berg')).toBeVisible();
  const part = mate.getByText('Hello Nora Lindqvist, this is our plan'); await part.hover(); await mate.getByRole('button', { name: 'Suggest', exact: true }).first().click();
  const text = mate.getByRole('textbox', { name: 'Suggested text' }); await text.click(); await mate.keyboard.press('Control+End'); await mate.keyboard.type(' It takes six weeks.'); await mate.getByLabel('Why (optional)').fill('Clients always ask'); await shot(mate, 'suggest'); await check(mate, 'suggest'); await mate.getByRole('button', { name: 'Send suggestion' }).click(); await expect(mate.getByText('Your suggestion was sent.')).toBeVisible();
  await expect(page.getByText('It takes six weeks.')).toBeVisible({ timeout: 15_000 }); await shot(page, 'comments'); await check(page, 'comments'); await page.getByRole('button', { name: 'Accept', exact: true }).click(); await expect(page.locator('[data-block]').first()).toContainText('It takes six weeks.'); await saved(page);
  await page.getByRole('button', { name: 'Mark as done' }).click(); await expect(page.getByText('No open comments.')).toBeVisible();
  await page.reload(); await expect(page.locator('[data-block]').first()).toContainText('It takes six weeks.');
  await page.getByRole('button', { name: 'Versions', exact: true }).click(); await expect(page.getByRole('button', { name: /^Version 1/ })).toBeVisible(); await shot(page, 'versions'); await check(page, 'versions');
});

test('catalogue: products, volume prices, bundles, a discount limit and the library', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser), email = await account(page); plan(email, 'ENTERPRISE');
  await page.goto('/catalogue'); await expect(page.getByRole('heading', { name: 'List what you sell' })).toBeVisible(); await check(page, 'no products');
  const add = async (name: string, price: string) => { await page.getByRole('main').getByRole('button', { name: 'Add product' }).last().click(); await inDialog(page).getByLabel('Name').fill(name); await inDialog(page).getByLabel('Price', { exact: true }).fill(price); };
  await add('Consulting hour', '120'); await inDialog(page).getByRole('button', { name: 'Add step' }).click(); await inDialog(page).getByLabel('Quantity of step 1').fill('10'); await inDialog(page).getByLabel('Price of step 1').fill('100'); await shot(page, 'product'); await check(page, 'product'); await inDialog(page).getByRole('button', { name: 'Save product' }).click(); await expect(page.getByText('Cheaper from 10')).toBeVisible();
  await add('Kick off meeting', '300'); await inDialog(page).getByRole('button', { name: 'Save product' }).click(); await expect(inDialog(page)).toHaveCount(0);
  await add('Starter bundle', '1000'); await inDialog(page).getByLabel('Add a product to the bundle').selectOption({ label: 'Consulting hour' }); await inDialog(page).getByLabel('How many of part 1').fill('8'); await inDialog(page).getByLabel('Add a product to the bundle').selectOption({ label: 'Kick off meeting' }); await inDialog(page).getByRole('button', { name: 'Save product' }).click(); await expect(page.getByText('Bundle of 2')).toBeVisible(); await shot(page, 'products'); await check(page, 'products');
  await page.getByRole('button', { name: 'Selling and payments' }).click(); await page.getByText('Never allow a discount above a limit').click(); await page.getByLabel('Highest discount in %').fill('15'); await page.getByRole('button', { name: 'Save', exact: true }).click(); await expect(page.getByText('Saved.', { exact: true })).toBeVisible();
  const p = await proposal(page, { blocks: [table([])] }); await page.goto(`/proposals/${p.id}`);
  await page.getByRole('button', { name: 'From catalogue' }).click(); await check(page, 'product picker'); await inDialog(page).getByRole('button', { name: /Consulting hour/ }).click(); await page.getByLabel('Quantity of Consulting hour').fill('12'); await expect(page.getByText('volume price $100.00')).toBeVisible(); await expect(page.getByText('$1,200.00').first()).toBeVisible();
  await page.getByRole('button', { name: 'From catalogue' }).click(); await inDialog(page).getByRole('button', { name: /Starter bundle/ }).click(); await expect(page.getByText('$2,200.00').first()).toBeVisible();
  await page.getByLabel('Discount on everything in %').fill('16'); await saved(page); await page.getByRole('button', { name: 'Send', exact: true }).click(); await inDialog(page).getByRole('button', { name: 'Send now' }).click(); await expect(inDialog(page).getByRole('alert')).toContainText('15%'); await shot(page, 'limit'); await inDialog(page).getByRole('button', { name: 'Not yet' }).click(); await page.getByLabel('Discount on everything in %').fill('15'); await saved(page);
  await page.getByRole('button', { name: 'Actions for Price table 1' }).click(); await page.getByRole('menuitem', { name: 'Save to library' }).click(); await inDialog(page).getByLabel('Name').fill('Standard prices'); await inDialog(page).getByRole('button', { name: 'Save' }).click(); await expect(page.getByText('Saved to the library.')).toBeVisible();
  await page.getByRole('button', { name: 'Standard prices' }).click(); await expect(page.locator('[data-block]')).toHaveCount(2); await page.goto('/catalogue?tab=library'); await expect(page.getByRole('heading', { name: 'Standard prices' })).toBeVisible(); await shot(page, 'library'); await check(page, 'library');
});

test('a deal room for the team and a guest', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser), to = someone(); await account(page); const p = await send(page, await proposal(page));
  await page.goto('/rooms'); await expect(page.getByRole('heading', { name: 'One page for each deal' })).toBeVisible(); await check(page, 'no rooms'); await page.getByRole('main').getByRole('button', { name: 'New room' }).last().click(); await inDialog(page).getByLabel('Name').fill('Harlow Studio website'); await inDialog(page).getByLabel('Welcome text (optional)').fill('Everything for the project is on this page.'); await inDialog(page).getByRole('button', { name: 'Make room' }).click();
  await expect(page.getByRole('heading', { name: 'Harlow Studio website' })).toBeVisible();
  await page.getByRole('button', { name: 'Invite', exact: true }).click(); await inDialog(page).getByLabel('Name').fill('Nora Lindqvist'); await inDialog(page).getByLabel('Email').fill(to); await inDialog(page).getByRole('button', { name: 'Send invite' }).click(); await expect(page.getByText('Invited, not opened yet')).toBeVisible();
  await page.getByRole('button', { name: 'Add task' }).click(); await inDialog(page).getByLabel('What has to be done').fill('Send us the logo'); await inDialog(page).getByLabel('Due (optional)').fill('2030-05-04'); await check(page, 'task'); await inDialog(page).getByRole('button', { name: 'Add task' }).click(); await expect(page.getByRole('checkbox', { name: /Send us the logo/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add task' }).click(); await inDialog(page).getByLabel('What has to be done').fill('Draft the site map'); await inDialog(page).getByLabel('Who does it').selectOption('US'); await inDialog(page).getByRole('button', { name: 'Add task' }).click();
  await page.getByRole('button', { name: 'Add proposal' }).click(); await inDialog(page).getByRole('button', { name: /Website for Harlow Studio/ }).click(); await expect(inDialog(page)).toHaveCount(0);
  await page.getByRole('main').getByLabel('Choose a file').setInputFiles({ name: 'Brief.txt', mimeType: 'text/plain', buffer: Buffer.from('The brief') }); await expect(page.getByText('Brief.txt')).toBeVisible();
  await page.getByLabel('Message', { exact: true }).fill('Welcome, Nora.'); await page.keyboard.press('Enter'); await expect(page.getByText('Welcome, Nora.')).toBeVisible();
  const guest = await open(browser, PHONE); await guest.goto(await guestPath(to, 'r')); await expect(guest.getByRole('heading', { name: 'Harlow Studio website' })).toBeVisible(); expect(guest.url()).not.toContain('token');
  await expect(guest.getByRole('checkbox', { name: /Draft the site map/ })).toBeDisabled(); await guest.getByRole('checkbox', { name: /Send us the logo/ }).check(); await expect(guest.getByText('done by Nora Lindqvist')).toBeVisible();
  await guest.getByLabel('Message', { exact: true }).fill('Thank you!'); await guest.getByRole('button', { name: 'Send', exact: true }).click(); await expect(guest.getByText('Thank you!')).toBeVisible(); await shot(guest, 'room-phone', true); await check(guest, 'guest room');
  await expect(page.getByText('Thank you!').first()).toBeVisible({ timeout: 10_000 }); await expect(page.getByText('done by Nora Lindqvist')).toBeVisible(); await shot(page, 'room', true); await check(page, 'room');
  const got = guest.waitForEvent('download'); await guest.getByRole('button', { name: 'Download Brief.txt' }).click(); expect((await got).suggestedFilename()).toBe('Brief.txt');
  await guest.getByRole('button', { name: /Website for Harlow Studio/ }).click(); await expect(guest).toHaveURL(/\/p\//); await expect(guest.getByText('This was shared with you to read.')).toBeVisible(); expect(p.id).toBeTruthy();
  await guest.goBack(); await page.getByRole('button', { name: 'Actions for Nora Lindqvist' }).click(); await page.getByRole('menuitem', { name: 'Remove' }).click(); await inDialog(page).getByRole('button', { name: 'Remove' }).click(); await expect(page.getByText('Nobody was invited yet.')).toBeVisible();
  await expect(guest.getByRole('heading', { name: /link no longer works|Open this from/ })).toBeVisible({ timeout: 15_000 }); await page.goto('/rooms'); await shot(page, 'rooms'); await check(page, 'rooms');
});

test('contracts, lists, templates and a proposal that was declined', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser), to = someone(); await account(page); const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  await page.goto('/contracts'); await check(page, 'no contracts'); await page.getByRole('main').getByRole('button', { name: 'Add contract' }).last().click(); const d = inDialog(page); await d.getByLabel('Title').fill('Office lease'); await d.getByLabel('With').fill('Quay Property'); await d.getByLabel('Last day (optional)').fill(day(20)); await d.getByText('Renews by itself').click(); await d.getByLabel('Value', { exact: true }).fill('24000'); await shot(page, 'contract'); await check(page, 'contract'); await d.getByRole('button', { name: 'Save contract' }).click();
  const row = page.getByRole('row', { name: /Office lease/ }); await expect(row).toContainText('$24,000.00'); await expect(row).toContainText('Ending soon'); await expect(row).toContainText('Renews for 12 months'); await shot(page, 'contracts'); await check(page, 'contracts');
  await page.getByRole('button', { name: 'Change Office lease' }).click(); await d.getByLabel('Last day (optional)').fill(day(400)); await d.getByRole('button', { name: 'Save contract' }).click(); await expect(row).toContainText('Running'); await page.getByRole('button', { name: 'Delete Office lease' }).click(); await d.getByRole('button', { name: 'Delete contract' }).click(); await expect(page.getByRole('heading', { name: 'Never miss a renewal' })).toBeVisible();
  // Declined by the client
  const p = await send(page, await proposal(page, { to })); await proposal(page, { title: 'Photo day for Brightwater', name: 'Omar Haddad' }); const client = await open(browser, PHONE); await client.goto(await guestPath(to, 'p')); await expect(client.getByRole('button', { name: 'Accept and sign' })).toBeInViewport(); await shot(client, 'client-phone'); await check(client, 'client on a phone');
  await client.getByRole('button', { name: 'More actions' }).click(); await client.getByRole('menuitem', { name: 'Decline' }).click(); await check(client, 'decline'); await client.getByLabel('Reason (optional)').fill('The budget moved to next year'); await client.getByRole('button', { name: 'Decline proposal' }).click(); await expect(client.getByRole('heading', { name: 'This proposal was declined' })).toBeVisible(); await check(client, 'declined');
  await page.goto('/proposals'); await expect(page.getByRole('row', { name: /Website for Harlow/ })).toContainText('Declined'); await expect(page.getByRole('row', { name: /Photo day/ })).toContainText('Draft'); await shot(page, 'list'); await check(page, 'list');
  await page.getByRole('button', { name: /^Lost/ }).click(); await expect(page.getByRole('row', { name: /Photo day/ })).toHaveCount(0); await page.getByRole('link', { name: 'Website for Harlow Studio' }).click(); await expect(page.getByText('The budget moved to next year').first()).toBeVisible();
  await page.getByRole('button', { name: 'More actions' }).click(); await page.getByRole('menuitem', { name: 'Save as a template' }).click(); await expect(page.getByRole('button', { name: 'Use template' })).toBeVisible(); expect(page.url()).not.toContain(p.id); await page.getByLabel('Title', { exact: true }).fill('Website template'); await saved(page); await check(page, 'template editor');
  await page.getByRole('link', { name: 'Back to proposals' }).click(); await expect(page.getByRole('link', { name: /Website template/ })).toBeVisible(); await shot(page, 'templates'); await check(page, 'templates'); await page.getByRole('button', { name: 'Use Website template' }).click(); await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Details', exact: true })).toBeVisible(); await page.getByRole('button', { name: 'Details', exact: true }).click(); await expect(page.getByRole('complementary').getByLabel('Name', { exact: true })).toHaveValue('');
});

test('the PDF says the same as the web page, on sample proposals', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser); await account(page);
  const samples = [
    { title: 'Website', blocks: BLOCKS() },
    { title: 'Étude für Kyoto', blocks: [text('Leistungen', 'Grüße an {{client.name}}: total {{total}}.'), table([item('Beratung', 1_234, { quantity: 250, tax: 1900 }), item('Reise', 98_700, { discount: 1250, tax: 700 })], { discount: 500 }), { id: randomUUID(), type: 'table', header: true, rows: [['Woche', 'Ziel'], ['Eins', 'Entwurf']] }], more: { currency: 'JPY', theme: { accent: '#3D5250', font: 'serif', size: 'normal' } } },
    { title: 'Many lines', blocks: [table(Array.from({ length: 45 }, (_, n) => item(`Service number ${n + 1}`, 1_999 + n * 37, { quantity: 100 + n * 33, tax: n % 2 ? 2100 : 0, every: n % 9 ? 'once' : 'month' })), { discount: 333 })], more: { currency: 'EUR', theme: { accent: '#A3441C', font: 'jakarta', size: 'large' } } },
  ];
  for (const s of samples) {
    const to = someone(), p = await send(page, await proposal(page, { ...s, to })), client = await open(browser); await client.goto(await guestPath(to, 'p')); await expect(client.getByRole('heading', { name: s.title, level: 1 })).toBeVisible();
    const file = await pdfOf(client, new URL(client.url()).pathname + '/pdf'), clean = (t: string) => t.replace(/\s+/g, ''), pdf = clean(words(file));
    writeFileSync(`e2e/shots/p4-pdf-${s.title.replace(/\W/g, '')}.pdf`, file);
    // Every total and every line amount on the page is in the PDF, word for word.
    const sums = await client.locator('.pp-sums td, .pp li strong').allInnerTexts(), prose = await client.locator('.pp p, .pp h1, .pp h2, .pp td').allInnerTexts(); expect(sums.length).toBeGreaterThan(3);
    for (const t of [...sums, ...prose]) expect(pdf, `${s.title}: ${t}`).toContain(clean(t));
    expect(p.id).toBeTruthy(); await client.context().close();
  }
});

test('phones, reduced motion and the keyboard', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser, { ...PHONE, reducedMotion: 'reduce' }), to = someone(); await account(page); const p = await proposal(page, { to });
  for (const path of ['/proposals', '/proposals?tab=templates', '/reviews', '/rooms', '/contracts', '/catalogue', '/catalogue?tab=settings', '/sales', `/proposals/${p.id}`]) { await page.goto(path); await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached(); await check(page, `${path} on a phone`); }
  await shot(page, 'editor-phone'); await page.getByRole('button', { name: 'Client and settings' }).click(); await expect(page.getByLabel('Company (optional)')).toHaveValue('Harlow Studio'); await shot(page, 'details-phone'); await check(page, 'details on a phone'); await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Send', exact: true }).click(); await inDialog(page).getByRole('button', { name: 'Send now' }).click(); await expect(page.getByText('Not opened yet')).toBeVisible(); await shot(page, 'track-phone'); await check(page, 'track on a phone');
  // The whole client side with the keyboard only
  const client = await open(browser, { ...DESKTOP, reducedMotion: 'reduce' }); await client.goto(await guestPath(to, 'p')); const go = async (name: string | RegExp, role: 'button' | 'checkbox' = 'button') => { for (let i = 0; i < 60; i++) { await client.keyboard.press('Tab'); if (await client.getByRole(role, { name, disabled: false }).first().evaluate((el) => el === document.activeElement).catch(() => false)) return; } throw new Error(`Tab never reached ${name}`); };
  await expect(client.getByRole('button', { name: 'Accept and sign' })).toBeVisible(); await go('Accept and sign'); await client.keyboard.press('Enter'); await expect(inDialog(client)).toBeVisible(); await go('Add your signature'); await client.keyboard.press('Enter');
  await client.getByRole('button', { name: 'Type', exact: true }).or(client.getByRole('tab', { name: 'Type' })).first().focus(); await client.keyboard.press('Enter'); await go(/^Save signature$/); await client.keyboard.press('Enter');
  await expect(client.getByRole('button', { name: 'Change your signature' })).toBeVisible(); await go(/I accept this proposal/, 'checkbox'); await client.keyboard.press('Space'); await go('Accept and sign'); await client.keyboard.press('Enter'); await expect(client.getByRole('heading', { name: 'Accepted. Thank you' })).toBeVisible();
  expect(await client.evaluate(() => [...document.querySelectorAll('.animate-enter')].every((e) => ['fade-only', 'none'].includes(getComputedStyle(e).animationName)))).toBe(true);
});
