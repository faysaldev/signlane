import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContextOptions, devices, expect, type Page, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { account, addPeople, drawSignature, PASSWORD, pdf, placeFor, signPath, someone, settled, sent } from './helpers';

const BASE = { baseURL: process.env.E2E_URL ?? 'http://localhost:3210' }, H = { Origin: BASE.baseURL };
const DESKTOP: BrowserContextOptions = { ...BASE, viewport: { width: 1440, height: 900 } }, PHONE: BrowserContextOptions = { ...BASE, ...devices['Pixel 7'] };
const problems: string[] = [];
const open = async (b: Browser, o: BrowserContextOptions = DESKTOP) => { const p = await (await b.newContext(o)).newPage(); p.on('pageerror', (e) => problems.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(m.text()); }); return p; };
test.beforeEach(() => { problems.length = 0; });
test.afterEach(() => { expect(problems).toEqual([]); });
const shot = async (page: Page, name: string) => { await page.waitForTimeout(700); await page.screenshot({ path: `e2e/shots/${name}.png` }); };
async function check(page: Page, name: string, skip: string[] = []) {
  await page.waitForTimeout(500); await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).disableRules(skip).analyze();
  expect.soft(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target + ' ' + n.any.map((a) => a.message)).slice(0, 3)}`)).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}
async function call<T = { id: string }>(page: Page, method: string, path: string, data: object = {}): Promise<T> {
  const r = await page.request.fetch(`/api${path}`, { method, headers: H, ...(method === 'GET' ? {} : { data }) });
  expect(r.ok(), `${method} ${path} ${r.ok() ? '' : await r.text()}`).toBe(true);
  return (await r.body()).length ? r.json() : (undefined as T);
}
const file = async (page: Page, name: string, buffer: Buffer) => (await (await page.request.post('/api/documents', { headers: H, multipart: { file: { name, mimeType: 'application/pdf', buffer } } })).json()) as { id: string };
interface Env { id: string; revision: number; recipients: { id: string }[]; documents: { id: string; revision: number }[] }
/** A template with one open role that signs, and a text field. */
async function template(page: Page, title = 'Volunteer agreement') {
  const env = await call<Env>(page, 'POST', '/envelopes', { documentId: (await file(page, `${title}.pdf`, await pdf())).id, template: true });
  const saved = await call<Env>(page, 'PUT', `/envelopes/${env.id}`, { revision: env.revision, title, message: '', expiryDays: 30, reminderDays: null, recipients: [{ id: null, roleName: 'Volunteer', name: '', email: '', role: 'SIGNER', step: 1 }], shared: true });
  const f = { page: 1, xPct: 10, wPct: 30, hPct: 5, fontSize: 12, required: true, value: null, signatureId: null, recipientId: saved.recipients[0]!.id, options: {}, locked: false };
  await call(page, 'PUT', `/envelopes/${env.id}/documents/${saved.documents[0]!.id}/fields`, { revision: saved.documents[0]!.revision, fields: [{ ...f, id: randomUUID(), type: 'SIGNATURE', label: '', yPct: 60 }, { ...f, id: randomUUID(), type: 'TEXT', label: 'City', yPct: 70 }] });
  return env.id;
}
async function consent(page: Page) { await page.getByLabel('I agree to sign electronically').check(); await page.getByRole('button', { name: 'Continue' }).click(); await page.getByRole('button', { name: 'Start' }).click(); }
const next = (p: Page) => p.getByRole('button', { name: 'Next', exact: true }).click();

test('a template with every kind of field, from building to signing', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser);
  await account(page);
  await page.goto('/templates');
  await expect(page.getByRole('heading', { name: 'Make your first template' })).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'New template' }).first().click();
  await (await chooser).setFiles({ name: 'Order form.pdf', mimeType: 'application/pdf', buffer: await pdf() });
  await page.getByLabel('Role name of person 1').fill('Customer');
  await expect(page.getByText('All changes saved')).toBeVisible();
  await shot(page, 'p3-template-roles'); await check(page, 'template roles');
  await next(page);
  await expect(page.locator('[data-page="1"] canvas')).toBeVisible();
  const add = async (t: string) => { await page.getByRole('button', { name: t, exact: true }).click(); };
  await add('Signature');
  await add('Number'); await page.getByLabel('Label').fill('Quantity'); await page.getByLabel('From', { exact: true }).fill('1'); await page.getByLabel('To', { exact: true }).fill('10');
  await add('Formula'); await page.getByLabel('Label').fill('Total'); await page.getByLabel('Formula', { exact: true }).fill('[Quantity] * 24.5');
  await shot(page, 'p3-formula'); await check(page, 'formula settings');
  await add('Dropdown'); await page.getByLabel('Label').fill('Size'); await page.getByLabel('Options, one per line').fill('Small\nLarge');
  await add('Choices'); await page.getByLabel('Question').fill('Delivery');
  await expect(page.locator('[data-field="RADIO"]')).toHaveCount(2);
  await add('Text'); await page.getByLabel('Label').fill('Address');
  const show = page.getByLabel('Show this field'); await show.selectOption({ index: (await show.locator('option').allTextContents()).findIndex((t) => t.includes('Delivery')) });
  await add('File'); await page.getByLabel('Label').fill('Your licence');
  await page.getByLabel('Keep fixed when the template is used').check();
  await expect(page.locator('[data-field]')).toHaveCount(8);
  await shot(page, 'p3-template-fields'); await check(page, 'template fields');
  await next(page);
  await page.getByText('Everyone in the team can use this template').click();
  await page.getByLabel('Tags').fill('orders, shop');
  await expect(page.getByText('All changes saved')).toBeVisible();
  await shot(page, 'p3-template-settings'); await check(page, 'template settings');
  await page.goto('/templates');
  await expect(page.getByText('orders · shop')).toBeVisible();
  await expect(page.locator('main canvas')).toHaveCount(1);
  await shot(page, 'p3-templates'); await check(page, 'templates');
  // Use it
  await page.getByRole('button', { name: 'Use Order form' }).click();
  await expect(page.getByText('Customer', { exact: true })).toBeVisible();
  await next(page);
  await expect(page.getByText('Enter a name')).toBeVisible();
  const to = someone();
  await page.getByLabel('Name of person 1').fill('Ines Duarte'); await page.getByLabel('Email of person 1').fill(to);
  await next(page);
  await page.locator('[data-field="ATTACHMENT"]').click();
  await expect(page.getByText('The template keeps this fixed')).toBeVisible();
  await next(page);
  await page.getByRole('button', { name: 'Send now' }).click(); await sent(page);
  await expect(page.getByText('Waiting for Ines Duarte')).toBeVisible();
  // Sign it on a phone
  const phone = await open(browser, PHONE);
  await phone.goto(await signPath(to)); await consent(phone);
  await expect(phone.locator('[data-page="1"] canvas')).toBeVisible();
  const quantity = phone.getByLabel('Quantity', { exact: true });
  for (let i = 0; i < 12; i++) { // the order follows the page, so answer whatever is asked
    await phone.waitForTimeout(250);
    if (await phone.getByRole('button', { name: 'Finish and sign' }).isVisible()) break;
    if (await phone.getByRole('button', { name: 'Sign', exact: true }).isVisible()) { await phone.getByRole('button', { name: 'Sign', exact: true }).click(); await drawSignature(phone); await phone.waitForTimeout(400); continue; }
    if (await quantity.isVisible()) { await quantity.fill('11'); await phone.getByRole('button', { name: 'Next', exact: true }).click(); await expect(phone.getByRole('alert').filter({ hasText: /10/ })).toBeVisible(); await shot(phone, 'p3-sign-number'); await quantity.fill('4'); }
    else if (await phone.getByLabel('Size', { exact: true }).isVisible()) { await phone.getByLabel('Size', { exact: true }).selectOption('Large'); await shot(phone, 'p3-sign-dropdown'); }
    else if (await phone.getByRole('group', { name: 'Delivery' }).isVisible()) { await phone.getByRole('group', { name: 'Delivery' }).getByRole('radio').first().check(); await shot(phone, 'p3-sign-radio'); await check(phone, 'radio answer', ['target-size']); // small boxes on the page repeat the large ones in the panel
      }
    else if (await phone.getByLabel('Address', { exact: true }).isVisible()) await phone.getByLabel('Address', { exact: true }).fill('Rua Nova 12');
    else if (await phone.getByText('Your licence').first().isVisible()) { await phone.locator('input[type=file]').setInputFiles({ name: 'licence.pdf', mimeType: 'application/pdf', buffer: await pdf() }); await expect(phone.getByText('licence.pdf').first()).toBeVisible(); await shot(phone, 'p3-sign-file'); }
    await phone.getByRole('button', { name: /^(Next|Done)$/ }).click();
  }
  await expect(phone.getByText('98.00').first()).toBeVisible();
  await phone.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(phone.getByRole('heading', { name: 'Signed. Thank you' })).toBeVisible();
  await expect(page.getByText('Files from signers')).toBeVisible({ timeout: 20_000 });
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download licence.pdf' }).click();
  expect((await readFile(await (await download).path())).subarray(0, 4).toString()).toBe('%PDF');
  // File it away afterwards
  await page.getByRole('button', { name: 'More actions' }).click(); await page.getByRole('menuitem', { name: 'Folder and tags' }).click();
  await page.getByRole('textbox', { name: 'Tags' }).fill('paid'); await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.goto('/envelopes'); await page.getByLabel('Filter by tag').selectOption('paid');
  await expect(page.getByRole('link', { name: /View Order form/ })).toBeVisible();
});

test('bulk send leaves out bad lines and shows progress', async ({ browser }) => {
  const page = await open(browser); await account(page); const id = await template(page);
  await page.goto(`/bulk?template=${id}`);
  await expect(page.getByText('Name, Email, City')).toBeVisible();
  const lines = Array.from({ length: 30 }, (_, i) => `Person ${i + 1},${i === 4 ? 'not-an-email' : someone()},${i === 9 ? '' : 'Lisbon'}`);
  await page.getByLabel(/Choose a CSV file/).setInputFiles({ name: 'December list.csv', mimeType: 'text/csv', buffer: Buffer.from(['Name,Email,City', ...lines].join('\r\n')) });
  await expect(page.getByText(/line.? with a problem/)).toBeVisible();
  await shot(page, 'p3-bulk-preview'); await check(page, 'bulk preview');
  await page.getByRole('button', { name: /^Send \d+ envelopes$/ }).click();
  await expect(page).toHaveURL(/\/bulk\/[0-9a-f-]{36}/);
  await expect(page.getByText(/of 30 sent|All 30 sent/)).toBeVisible({ timeout: 40_000 });
  await shot(page, 'p3-bulk-done'); await check(page, 'bulk result');
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Get lines not sent' }).click();
  expect(await readFile(await (await download).path(), 'utf8')).toContain('not-an-email');
});

test('a visitor fills in a public form', async ({ browser }) => {
  const page = await open(browser); await account(page); await template(page);
  await page.goto('/brand'); await page.getByLabel('Name shown to signers').fill('Harbour Rescue'); await page.getByLabel('Colour', { exact: true }).fill('#1D4F8C'); await page.getByRole('button', { name: 'Save brand' }).click(); await expect(page.getByText('Brand saved.')).toBeVisible();
  await page.goto('/forms'); await page.getByRole('button', { name: 'New form' }).first().click();
  await page.getByLabel('Template', { exact: true }).selectOption({ label: 'Volunteer agreement' }); await page.getByLabel('Text above the form (optional)').fill('Join us for the spring season.');
  await page.getByRole('button', { name: 'Create form' }).click();
  await expect(page.getByRole('heading', { name: 'Volunteer agreement' })).toBeVisible();
  await shot(page, 'p3-forms'); await check(page, 'forms');
  const path = await page.getByRole('link', { name: 'Open' }).getAttribute('href');
  const visitor = await open(browser, PHONE), email = someone();
  await visitor.goto(path!);
  await expect(visitor.getByText('Harbour Rescue')).toBeVisible();
  await shot(visitor, 'p3-form-phone'); await check(visitor, 'public form');
  await visitor.getByRole('button', { name: 'Email me the link' }).click(); await expect(visitor.getByText('Enter your name')).toBeVisible();
  await visitor.getByLabel('Your name').fill('Kofi Mensah'); await visitor.getByLabel('Your email').fill(email); await visitor.getByRole('button', { name: 'Email me the link' }).click();
  await expect(visitor.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();
  await visitor.goto(await signPath(email, /./)); await consent(visitor);
  await visitor.getByRole('button', { name: 'Sign', exact: true }).click(); await drawSignature(visitor);
  await visitor.getByLabel('City', { exact: true }).fill('Accra');
  await shot(visitor, 'p3-sign-branded'); await check(visitor, 'branded signing');
  await visitor.getByRole('button', { name: 'Done', exact: true }).click(); await visitor.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(visitor.getByRole('heading', { name: 'Signed. Thank you' })).toBeVisible();
  await page.getByRole('switch').press('Space'); await expect(page.getByText('Closed', { exact: true })).toBeVisible();
  await visitor.goto(path!); await expect(visitor.getByRole('heading', { name: 'This form is closed' })).toBeVisible();
});

test('signing in person on the sender’s device', async ({ browser }) => {
  const page = await open(browser, { ...BASE, ...devices['iPad Mini'], browserName: undefined } as BrowserContextOptions); await account(page);
  const e = await call<Env>(page, 'POST', '/envelopes', { documentId: (await file(page, 'Rental waiver.pdf', await pdf())).id });
  await page.goto(`/envelopes/${e.id}`);
  await page.getByLabel('Name of person 1').fill('Amara Silva'); await page.getByRole('button', { name: 'More options for person 1' }).click(); await page.getByText('Signs in person, on your device').click();
  await next(page); await placeFor(page, 'Amara Silva', ['Signature']); await next(page); await page.getByRole('button', { name: 'Send now' }).click(); await sent(page);
  await page.getByRole('button', { name: 'Sign on this device' }).click();
  await shot(page, 'p3-in-person'); await check(page, 'hand over');
  await page.getByRole('button', { name: 'Start signing' }).click();
  await expect(page.getByText('Signing as Amara Silva').first()).toBeVisible();
  expect((await page.request.get('/api/me')).status()).toBe(401);
  await consent(page); await page.getByRole('button', { name: 'Sign', exact: true }).click(); await drawSignature(page);
  await page.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(page.getByText('Please hand the device back')).toBeVisible();
  await shot(page, 'p3-hand-back'); await check(page, 'hand back');
});

test('team: invite, roles, a shared template, removal', async ({ browser }) => {
  test.setTimeout(90_000);
  const page = await open(browser); await account(page, 'Maya Collins'); await template(page);
  const guest = await open(browser), email = await account(guest, 'Noah Berg');
  await page.goto('/team'); await page.getByLabel('Team name').fill('Harbour Studio'); await page.getByRole('button', { name: 'Save name' }).click(); await expect(page.getByText('Name saved.')).toBeVisible();
  await page.getByRole('button', { name: 'Invite someone' }).click(); await page.getByRole('dialog').getByLabel('Email').fill(email); await page.getByRole('dialog').getByLabel('Role').selectOption('VIEWER');
  await check(page, 'invite dialog'); await page.getByRole('button', { name: 'Send invitation' }).click(); await expect(page.getByText(`Invitation sent to ${email}.`)).toBeVisible();
  let token = ''; for (let i = 0; i < 100 && !token; i++) { const { messages } = await (await fetch(`http://localhost:8026/api/v1/search?query=${encodeURIComponent(`to:"${email}" subject:"invited you"`)}`)).json(); if (messages[0]) token = /invite#token=([\w-]+)/.exec((await (await fetch(`http://localhost:8026/api/v1/message/${messages[0].ID}`)).json()).Text)?.[1] ?? ''; else await page.waitForTimeout(100); }
  await guest.context().clearCookies();
  await guest.goto(`/invite#token=${token}`); await expect(guest.getByRole('heading', { name: 'Join Harbour Studio' })).toBeVisible(); expect(guest.url()).not.toContain(token);
  await shot(guest, 'p3-invite'); await check(guest, 'invite');
  await guest.getByRole('link', { name: 'Log in to join' }).click(); await guest.getByLabel('Email').fill(email); await guest.getByLabel('Password').fill(PASSWORD); await guest.getByRole('button', { name: 'Log in' }).click();
  await guest.getByRole('button', { name: 'Join the team' }).click(); await expect(guest).toHaveURL(/dashboard/);
  const menu = guest.getByRole('navigation', { name: 'Main' });
  await menu.getByRole('button', { name: 'Manage' }).click();
  await expect(menu.getByRole('link', { name: 'Team' })).toBeVisible();
  for (const hidden of ['Bulk send', 'Public forms', 'Contacts', 'Reports', 'Brand', 'Plan and billing']) await expect(menu.getByRole('link', { name: hidden })).toHaveCount(0);
  await expect(guest.getByRole('button', { name: 'Upload a file' })).toHaveCount(0);
  await guest.goto('/templates'); await guest.getByRole('link', { name: /Volunteer agreement/ }).click(); await expect(guest.getByText('Shared by Maya Collins')).toBeVisible(); await expect(guest.getByRole('button', { name: 'Use template' })).toHaveCount(0);
  await check(guest, 'viewer template');
  await page.reload(); await page.getByRole('button', { name: 'Actions for Noah Berg' }).click(); await page.getByRole('menuitem', { name: 'Change role' }).click(); await page.getByLabel('Role', { exact: true }).selectOption('MEMBER'); await page.getByRole('button', { name: 'Save role' }).click(); await expect(page.getByText('Role changed.')).toBeVisible();
  await page.getByText('What each role can do').click(); await shot(page, 'p3-team'); await check(page, 'team');
  await guest.reload(); await guest.getByRole('button', { name: 'Use template' }).click(); await expect(guest.getByLabel('Name of person 1')).toBeVisible();
  await page.getByRole('button', { name: 'Actions for Noah Berg' }).click(); await page.getByRole('menuitem', { name: 'Remove from team' }).click(); await check(page, 'remove dialog'); await page.getByRole('button', { name: 'Remove from team' }).click(); await expect(page.getByText('Noah Berg was removed.')).toBeVisible();
  await guest.goto('/templates'); await expect(guest.getByRole('heading', { name: 'Make your first template' })).toBeVisible();
});

test('groups, a condition and a delay', async ({ browser }) => {
  const page = await open(browser); await account(page);
  await page.goto('/contacts'); await page.getByRole('button', { name: 'Signing groups' }).click(); await page.getByRole('button', { name: 'New group' }).first().click();
  await page.getByLabel('Group name').fill('Finance'); const [x, y] = [someone(), someone()];
  for (const [i, [n, m]] of [['Ada Obi', x], ['Leo Hart', y]].entries()) { await page.getByLabel(`Name of person ${i + 1}`).fill(n!); await page.getByLabel(`Email of person ${i + 1}`).fill(m!); }
  await check(page, 'group dialog'); await page.getByRole('button', { name: 'Save group' }).click(); await expect(page.getByText('Ada Obi, Leo Hart')).toBeVisible();
  const e = await call<Env>(page, 'POST', '/envelopes', { documentId: (await file(page, 'Budget.pdf', await pdf())).id }), a = someone();
  await page.goto(`/envelopes/${e.id}`); await addPeople(page, [{ name: 'Priya Nair', email: a }]);
  await page.getByRole('button', { name: 'Add a group' }).click(); await page.getByRole('menuitem', { name: /Finance/ }).click(); await page.getByText('In a set order').click();
  await expect(page.getByText('All changes saved')).toBeVisible();
  await next(page); await placeFor(page, 'Priya Nair', ['Signature', 'Checkbox']); await page.getByLabel('Label').fill('Over 5,000'); await page.getByLabel('Required').uncheck(); await placeFor(page, 'Finance', ['Signature']);
  await page.getByRole('button', { name: /People/ }).click(); await page.getByRole('button', { name: 'More options for person 2' }).click();
  await page.getByLabel('Take part').selectOption({ label: 'If Priya Nair answers “Over 5,000”' });
  await expect(page.getByText('All changes saved')).toBeVisible();
  await shot(page, 'p3-condition'); await check(page, 'person options');
  await next(page); await next(page); await expect(page.getByText('Only for some answers')).toBeVisible(); await page.getByRole('button', { name: 'Send now' }).click(); await sent(page); await expect(page.getByText('Waiting for Priya Nair')).toBeVisible();
  const s = await open(browser); await s.goto(await signPath(a)); await consent(s); await s.getByRole('button', { name: 'Sign', exact: true }).click(); await drawSignature(s);
  await s.waitForTimeout(500); if (await s.getByRole('button', { name: /^(Next|Done)$/ }).isVisible()) await s.getByRole('button', { name: /^(Next|Done)$/ }).click();
  await s.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(s.getByRole('heading', { name: 'Signed. Thank you' })).toBeVisible();
  await expect(page.getByText('Not needed').first()).toBeVisible({ timeout: 20_000 }); await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible({ timeout: 20_000 });
  await shot(page, 'p3-skipped'); await check(page, 'skipped person');
});

test('merge, turn and reorder pages, with the keyboard too', async ({ browser }) => {
  const page = await open(browser); await account(page);
  const first = await file(page, 'First.pdf', await pdf([{ w: 595, h: 842 }, { w: 595, h: 842 }])); await file(page, 'Second.pdf', await pdf([{ w: 842, h: 595 }]));
  await page.goto(`/arrange?from=${first.id}`); await expect(page.locator('main canvas')).toHaveCount(2);
  await page.getByRole('button', { name: 'Add from My files' }).click(); await page.getByRole('menuitem', { name: 'Second' }).click(); await expect(page.locator('main canvas')).toHaveCount(3);
  await page.getByRole('button', { name: 'Move page 3 earlier' }).focus(); await page.keyboard.press('Enter'); await page.getByRole('button', { name: 'Move page 2 earlier' }).click();
  await page.getByRole('button', { name: 'Turn page 1' }).click(); await page.getByRole('button', { name: 'Remove page 3' }).click();
  await expect(page.getByText(/1 · Second, page 1/)).toBeVisible();
  await page.getByLabel('Name of the new document').fill('Combined'); await shot(page, 'p3-arrange'); await check(page, 'arrange');
  await page.getByRole('button', { name: 'Save as new document' }).click(); await expect(page).toHaveURL(/\/documents\//); await expect(page.locator('[data-page="1"] canvas')).toBeVisible();
  const d = await call<{ name: string; pages: { width: number; height: number; rotation: number }[] }>(page, 'GET', `/documents/${page.url().split('/').pop()}`);
  expect([d.name, d.pages.map((p) => [p.width, p.height, p.rotation])]).toEqual(['Combined', [[842, 595, 90], [595, 842, 0]]]);
});

test('someone signs while a person is away', async ({ browser }) => {
  const away = await open(browser), awayEmail = await account(away, 'Priya Nair'), standIn = someone();
  await away.goto('/settings');
  await away.getByLabel('Their name').fill('Tom Okafor'); await away.getByLabel('Their email').fill(standIn);
  await away.getByLabel('Last day').fill(new Date(Date.now() + 5 * 86_400_000).toLocaleDateString('en-CA'));
  await away.getByRole('button', { name: 'Save', exact: true }).click(); await expect(away.getByText(/Tom Okafor/).first()).toBeVisible();
  await check(away, 'delegation');
  const page = await open(browser); await account(page);
  const e = await call<Env>(page, 'POST', '/envelopes', { documentId: (await file(page, 'Lease.pdf', await pdf())).id });
  await page.goto(`/envelopes/${e.id}`); await addPeople(page, [{ name: 'Priya Nair', email: awayEmail }]);
  await next(page); await placeFor(page, 'Priya Nair', ['Signature']); await next(page); await page.getByRole('button', { name: 'Send now' }).click(); await sent(page);
  await expect(page.getByText(/Tom Okafor/).first()).toBeVisible({ timeout: 10_000 });
  const tom = await open(browser); await tom.goto(await signPath(standIn)); await consent(tom); await expect(tom.getByRole('button', { name: 'Sign', exact: true })).toBeVisible();
});

test('a Word file becomes a PDF', async ({ browser }) => {
  const page = await open(browser); await account(page); await page.goto('/dashboard');
  await page.getByLabel('Choose a file').setInputFiles('e2e/fixtures/sample.docx');
  await expect(page.locator('[data-page="1"] canvas')).toBeVisible({ timeout: 40_000 });
});

test('buying, changing and cancelling a plan', async ({ browser }) => {
  // Stripe is not connected here, so its answers are filled in. The server side has its own tests.
  const page = await open(browser); await account(page);
  const off = async (r: import('@playwright/test').Route) => { const x = await r.fetch(); await r.fulfill({ response: x, json: { ...(await x.json()), connected: false } }); };
  await page.route('**/api/billing', off); await page.route('**/api/plans', off);
  await page.goto('/billing'); await expect(page.getByText('Payments are not set up on this server yet')).toBeVisible(); await expect(page.getByRole('button', { name: /^Choose / })).toHaveCount(0); await check(page, 'billing without Stripe');
  const prices = [['PERSONAL', 1190], ['STANDARD', 2350], ['BUSINESS', 3875]].map(([plan, amount]) => ({ plan, amount, currency: 'usd', interval: 'month' }));
  const real = await call<{ plan: object }>(page, 'GET', '/billing'), plans = await call<object>(page, 'GET', '/plans');
  let state: object = { ...real, connected: true, prices }; const asked: unknown[] = [];
  await page.route('**/api/plans', (r) => r.fulfill({ json: { ...plans, connected: true, prices } })); await page.route('**/api/billing', (r) => r.fulfill({ json: state }));
  await page.route('**/api/billing/*', (r) => { asked.push([new URL(r.request().url()).pathname, r.request().postDataJSON()]); if (r.request().url().endsWith('checkout')) { state = { ...state, plan: { ...real.plan, name: 'BUSINESS', status: 'active', seats: 3, trialEndsAt: null }, hasSubscription: true, renewsAt: '2027-01-22T10:00:00Z', invoices: [{ id: 'in_1', number: 'A-0001', date: '2026-12-22T10:00:00Z', amount: 11625, currency: 'usd', status: 'paid', url: 'https://invoice.stripe.com/x' }] }; return r.fulfill({ json: { url: null } }); } state = { ...state, cancelAt: r.request().url().endsWith('cancel') ? '2027-01-22T10:00:00Z' : null, renewsAt: r.request().url().endsWith('cancel') ? null : '2027-01-22T10:00:00Z' }; return r.fulfill({ status: 204 }); });
  await page.reload(); await expect(page.getByText('$38.75')).toBeVisible(); await shot(page, 'p3-billing'); await check(page, 'billing');
  await page.getByRole('button', { name: 'Choose Business' }).click(); await page.getByLabel('Seats').selectOption('3'); await expect(page.getByText('$116.25')).toBeVisible(); await shot(page, 'p3-checkout'); await check(page, 'choose plan');
  await page.getByRole('button', { name: 'Continue to payment' }).click(); await expect(page.getByText('Renews on')).toBeVisible(); await expect(page.getByText('A-0001')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel plan' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Cancel plan' }).click(); await expect(page.getByText('Cancelled. You keep this plan until')).toBeVisible();
  await page.getByRole('button', { name: 'Keep my plan' }).click(); await expect(page.getByText('Renews on')).toBeVisible();
  expect(asked[0]).toEqual(['/api/billing/checkout', { plan: 'BUSINESS', seats: 3 }]);
  await page.goto('/pricing'); await expect(page.getByText('$38.75')).toBeVisible(); await shot(page, 'p3-pricing'); await check(page, 'pricing with prices');
});

for (const [label, options] of [['desktop', DESKTOP], ['phone', PHONE]] as const) test(`new pages on ${label}`, async ({ browser }) => {
  test.setTimeout(90_000);
  const page = await open(browser, { ...options, reducedMotion: 'reduce' }); await account(page); await template(page);
  await call(page, 'POST', '/folders', { name: 'Volunteers', kind: 'TEMPLATE', shared: true }); await call(page, 'POST', '/contacts', { name: 'Lena Fischer', email: someone(), company: 'Fischer and Sons' });
  const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10), counts = [3, 7, 2, 0, 5, 9, 12, 4, 6, 1, 8, 11, 3, 5];
  const rows = [['Maya Collins', 41, 33, 2, 6, 5.4], ['Noah Berg', 35, 22, 1, 12, 61.2]].map(([name, sent, completed, declined, waiting, hoursToComplete]) => ({ userId: randomUUID(), name, sent, completed, declined, waiting, hoursToComplete }));
  await page.route('**/api/reports?*', (r) => r.fulfill({ json: { rows, total: { sent: 76, completed: 55, declined: 3, waiting: 18, hoursToComplete: 27.7 }, days: counts.map((n, i) => ({ day: day(27 - i * 2), sent: n, completed: Math.floor(n * 0.7) })) } }));
  for (const path of ['/templates', '/bulk', '/forms', '/contacts', '/team', '/brand', '/reports', '/billing', '/settings', '/signatures', '/arrange', '/pricing', '/invite', '/f/AAAAAAAAAAAAAAAAAAAAAA']) {
    await page.goto(path); await page.waitForTimeout(900);
    await check(page, `${path} on ${label}`); await shot(page, `p3-page${path.replaceAll('/', '-').slice(0, 14)}-${label}`);
  }
});
