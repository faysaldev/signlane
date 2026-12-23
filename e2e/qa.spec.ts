import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContextOptions, devices, expect, type Page, test } from '@playwright/test';
import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { account, drawSignature, mailToken, PASSWORD, pdf, settled, signPath, someone, uploadPdf } from './helpers';

const BASE = { baseURL: process.env.E2E_URL ?? 'http://localhost:3210' }, H = { Origin: BASE.baseURL };
const DESKTOP: BrowserContextOptions = { ...BASE, viewport: { width: 1440, height: 900 } }, PHONE: BrowserContextOptions = { ...BASE, ...devices['Pixel 7'] };
const open = async (b: Browser, o: BrowserContextOptions = DESKTOP) => (await b.newContext(o)).newPage();
async function check(page: Page, name: string) {
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect.soft(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target + ' ' + n.any.map((a) => a.message)).slice(0, 3)}`)).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}
async function call<T = { id: string }>(page: Page, method: string, path: string, data: object = {}): Promise<T> {
  const r = await page.request.fetch(`/api${path}`, { method, headers: H, ...(method === 'GET' ? {} : { data }) });
  expect(r.ok(), `${method} ${path} ${r.ok() ? '' : await r.text()}`).toBe(true);
  return (await r.body()).length ? r.json() : (undefined as T);
}
const file = async (page: Page, name: string, buffer: Buffer) => (await (await page.request.post('/api/documents', { headers: H, multipart: { file: { name, mimeType: 'application/pdf', buffer } } })).json()) as { id: string };
interface Env { id: string; revision: number; recipients: { id: string }[]; documents: { id: string; revision: number; fieldCounts: Record<string, number> }[] }
/** An envelope with a signature field for each person. */
async function envelope(page: Page, title: string, people: { name: string; email: string }[]) {
  const e = await call<Env>(page, 'POST', '/envelopes', { documentId: (await file(page, 'scan 0042.pdf', await pdf())).id });
  const s = await call<Env>(page, 'PUT', `/envelopes/${e.id}`, { revision: e.revision, title, message: '', expiryDays: 30, reminderDays: null, recipients: people.map((p) => ({ id: null, ...p, role: 'SIGNER', step: 1 })) });
  await call(page, 'PUT', `/envelopes/${e.id}/documents/${s.documents[0]!.id}/fields`, { revision: s.documents[0]!.revision, fields: s.recipients.map((r, i) => ({ id: randomUUID(), type: 'SIGNATURE', page: 1, xPct: 10, yPct: 50 + i * 10, wPct: 30, hPct: 5, fontSize: 12, required: true, value: null, signatureId: null, recipientId: r.id, options: {}, locked: false, label: '' })) });
  return call<Env>(page, 'GET', `/envelopes/${e.id}`);
}
const totp = (secret: string) => {
  const bits = [...secret.replace(/\W/g, '')].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join(''), key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac('sha1', key).update(n).digest(), o = h[19]! & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
};
async function drop(page: Page, name: string, type: string, body: Buffer) {
  const data = await page.evaluateHandle(([n, t, b]) => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(b!), (c) => c.charCodeAt(0))], n!, { type: t })); return d; }, [name, type, body.toString('base64')]);
  for (const e of ['dragenter', 'dragover', 'drop']) await page.dispatchEvent('main', e, { dataTransfer: data });
}

test('the editor works before the pages arrive, and says so when they cannot', async ({ page }) => {
  await account(page); const d = await file(page, 'Slow file.pdf', await pdf());
  let go = () => {}; const wait = new Promise<void>((r) => { go = r; });
  await page.route((u) => u.port === '9200', async (r) => { await wait; await r.continue(); });
  await page.goto(`/documents/${d.id}`);
  await expect(page.getByText('Loading the document')).toBeVisible(); await expect(page.getByRole('button', { name: 'Signature', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Text', exact: true }).click(); await expect(page.locator('[data-field]')).toHaveCount(1);
  await check(page, 'loading editor'); go(); await expect(page.locator('[data-page="1"] canvas')).toBeVisible(); await expect(page.getByText('Loading the document')).toBeHidden(); await expect(page.locator('[data-field]')).toHaveCount(1);
  const other = await page.context().newPage(); await other.goto('/dashboard'); await other.route((u) => u.port === '9200', (r) => r.abort());
  const e = await file(other, 'Lost file.pdf', await pdf()); await other.goto(`/documents/${e.id}`); await expect(other.getByRole('alert').getByRole('button', { name: 'Try again' })).toBeVisible();
  await other.unroute((u) => u.port === '9200').catch(() => {}); await other.unrouteAll(); await other.getByRole('button', { name: 'Try again' }).click(); await expect(other.locator('[data-page="1"] canvas')).toBeVisible();
  await other.goto(`/documents/${d.id}`); await expect(page.getByText('also open in another tab')).toBeVisible(); await other.close(); await expect(page.getByText('also open in another tab')).toBeHidden();
  await page.getByRole('button', { name: 'Rename this document' }).click(); await page.getByLabel('Name of this document').fill('Quick file'); await page.keyboard.press('Enter'); await expect(page.getByRole('heading', { name: 'Quick file' })).toBeVisible();
  await page.goto('/documents'); await expect(page.getByRole('link', { name: /Quick file/ })).toBeVisible();
});
test('a new field looks for an empty spot, and one on top of words says so', async ({ page }) => {
  await account(page); await page.goto('/dashboard'); await uploadPdf(page, await pdf());
  await page.getByRole('button', { name: 'Text', exact: true }).click(); await page.getByRole('region', { name: 'Field settings' }).getByLabel('Text', { exact: true }).fill('Covering');
  await expect(page.getByText(/covers? (some )?(words|text)/i)).toHaveCount(0);
  const f = page.locator('[data-field]').first(), a = (await f.boundingBox())!, sheet = (await page.locator('[data-page="1"]').boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(sheet.x + sheet.width * 0.25, sheet.y + sheet.height * 0.088, { steps: 12 }); await page.mouse.up();
  await expect(page.getByText(/covers? (some )?(words|text)/i)).toBeVisible();
});
test('drop a file, and files that cannot be used are explained', async ({ page }) => {
  await account(page); await page.goto('/dashboard'); await expect(page.getByRole('heading', { name: 'Quick actions' })).toBeVisible();
  await drop(page, 'notes.zip', 'application/zip', Buffer.from('PK nothing')); await expect(page.getByText(/PDF, Word|cannot|not a file/i).last()).toBeVisible(); await expect(page).toHaveURL(/dashboard/);
  await page.reload(); await expect(page.getByRole('heading', { name: 'Quick actions' })).toBeVisible();
  await drop(page, 'Dropped lease.pdf', 'application/pdf', await pdf()); await expect(page).toHaveURL(/\/documents\/[0-9a-f-]{36}/, { timeout: 20_000 }); await expect(page.getByRole('heading', { name: /Dropped lease/ })).toBeVisible();
});
test('lists use the subject and can be searched', async ({ page }) => {
  await account(page); const e = await envelope(page, 'Lease for Harbour Road', [{ name: 'Ana Ruiz', email: someone() }]); await file(page, 'Tax form.pdf', await pdf());
  await page.goto('/documents'); await expect(page.getByRole('link', { name: /Lease for Harbour Road/ })).toBeVisible(); await expect(page.getByRole('link', { name: /Tax form/ })).toBeVisible();
  await page.getByLabel('Search my files').fill('harbour'); await expect(page.getByRole('link', { name: /Tax form/ })).toHaveCount(0); await expect(page.getByRole('link', { name: /Lease for Harbour Road/ })).toBeVisible();
  await page.getByLabel('Search my files').fill('nothing like it'); await expect(page.getByText('No file matches “nothing like it”')).toBeVisible(); await check(page, 'files search');
  await page.goto('/envelopes'); await page.getByLabel('Search agreements').fill('road'); await expect(page.getByRole('link', { name: /^Lease for Harbour Road/ })).toBeVisible(); await page.getByLabel('Search agreements').fill('zebra'); await expect(page.getByText('No agreement matches “zebra”')).toBeVisible();
  await page.goto('/templates'); await page.getByLabel('Search templates').fill('zebra'); await expect(page.getByText('No template matches “zebra”')).toBeVisible();
  await page.goto('/dashboard'); await expect(page.getByRole('button', { name: 'Continue signing 2 drafts to finish' }).or(page.getByRole('button', { name: /^Continue signing/ }))).toBeVisible(); expect(e.id).toBeTruthy();
});
test('nobody loses fields without being asked, and sending later is easy', async ({ page }) => {
  await account(page); const e = await envelope(page, 'Two owners', [{ name: 'Ana Ruiz', email: someone() }, { name: 'Ben Okafor', email: someone() }]), counts = async () => { const x = await call<Env>(page, 'GET', `/envelopes/${e.id}`); return [x.recipients.length, ...x.recipients.map((r) => x.documents[0]!.fieldCounts[r.id] ?? 0)]; };
  await page.goto(`/envelopes/${e.id}`); await page.getByRole('button', { name: 'Remove person 2' }).click(); const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Remove Ben Okafor?' })).toBeVisible(); await check(page, 'remove a person'); await dialog.getByRole('button', { name: 'Go back' }).click(); expect(await counts()).toEqual([2, 1, 1]);
  await page.getByRole('button', { name: 'Remove person 2' }).click(); await dialog.getByRole('button', { name: 'Remove', exact: true }).click(); await expect(dialog).toBeHidden(); await expect(page.getByText('All changes saved')).toBeVisible(); await expect.poll(counts).toEqual([1, 2]);
  await page.getByRole('button', { name: 'Rename this agreement' }).click(); await page.getByLabel('Name of this agreement').fill('One owner'); await page.keyboard.press('Enter'); await expect(page.getByRole('heading', { name: 'One owner' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: 'Review' }).click(); await expect(page.getByLabel('Subject')).toHaveValue('One owner'); await page.getByLabel('Send at a later time').check(); await page.getByRole('button', { name: 'Next Monday at 9:00' }).click();
  await expect(page.getByText(/^It goes out on .*09:00/)).toBeVisible(); await check(page, 'schedule'); await page.getByRole('button', { name: 'Schedule' }).click(); await expect(page.getByText(/Goes out/)).toBeVisible();
});
test('a signature gets a name and can be the default', async ({ page }) => {
  await account(page); await page.goto('/signatures');
  for (const n of [1, 2]) { await page.getByRole('button', { name: /signature$/i }).first().click(); await drawSignature(page); await expect(page.getByRole('button', { name: /^Name / })).toHaveCount(n); }
  await page.getByRole('button', { name: /^Name / }).last().click(); await page.getByRole('dialog').getByLabel('Name').fill('Work'); await page.getByRole('dialog').getByRole('button', { name: 'Save name' }).click(); await expect(page.getByText('Work', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Make Work the default' }).click(); await expect(page.getByRole('listitem').filter({ hasText: 'Work' }).getByText('Default')).toBeVisible(); await expect(page.getByText('Default', { exact: true })).toHaveCount(1); await check(page, 'signatures');
});
test('settings for language, time zone and emails are kept', async ({ page }) => {
  await account(page); await page.goto('/settings'); await page.getByLabel('Language for signing').selectOption('fr'); await page.getByLabel('Time zone').selectOption('Asia/Tokyo'); await page.getByText(/^Email me when something I sent/).click();
  await expect.poll(async () => (await call<{ prefs: object }>(page, 'GET', '/me')).prefs).toMatchObject({ language: 'fr', timezone: 'Asia/Tokyo', emailUpdates: false, emailTeam: true });
  await page.reload(); await expect(page.getByLabel('Time zone')).toHaveValue('Asia/Tokyo'); await expect(page.getByLabel(/^Email me when something I sent/)).not.toBeChecked(); await check(page, 'settings');
});
test('contacts come in from a file, and an automation can be tried', async ({ page }) => {
  await account(page); await page.goto('/contacts'); await page.getByRole('button', { name: 'Import' }).click();
  await page.getByLabel('Choose a CSV file').setInputFiles({ name: 'people.csv', mimeType: 'text/csv', buffer: Buffer.from('Name,Email,Company\nAna Ruiz,ana@example.test,"Ruiz, Studio"\nBroken,not an address,\nBen,ben@example.test,') });
  await expect(page.getByText('2 contacts added')).toBeVisible(); await expect(page.getByText(/^Row 3:/)).toBeVisible(); await check(page, 'import'); await page.getByRole('button', { name: 'Done' }).click(); await expect(page.getByText('Ruiz, Studio')).toBeVisible();
  await page.goto('/automations'); await page.getByRole('list').getByRole('button').first().click(); await page.getByRole('button', { name: 'Try it' }).click(); await expect(page.getByText('Nothing like this has happened yet')).toBeVisible(); await check(page, 'try an automation');
});
test('the ends of a link are explained, and the finished file passes the check page', async ({ browser }) => {
  const page = await open(browser); await account(page); const [a, b] = [someone(), someone()], e = await envelope(page, 'Short agreement', [{ name: 'Ana Ruiz', email: a }]);
  await call(page, 'POST', `/envelopes/${e.id}/send`, { revision: e.revision, sendAt: null }); const ana = await open(browser, PHONE); await ana.goto(await signPath(a));
  await ana.getByLabel('I agree to sign electronically').check(); await ana.getByRole('button', { name: 'Continue' }).click(); await ana.getByRole('button', { name: 'Start' }).click(); await ana.getByRole('button', { name: 'Sign', exact: true }).click(); await drawSignature(ana); await ana.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(ana.getByRole('heading', { name: /signed|done|finished|thank/i }).first()).toBeVisible({ timeout: 20_000 });
  await page.goto(`/envelopes/${e.id}`); await expect(page.getByText('Completed').first()).toBeVisible({ timeout: 20_000 });
  const id = e.documents[0]!.id; let signed = Buffer.alloc(0); await expect(async () => { const { url } = await call<{ url: string }>(page, 'GET', `/documents/${id}/file?kind=final`); signed = Buffer.from(await (await fetch(url)).arrayBuffer()); expect(signed.subarray(0, 4).toString()).toBe('%PDF'); }).toPass({ timeout: 20_000 });
  const visitor = await open(browser); await visitor.goto('/verify'); const pick = visitor.locator('input[type=file]');
  await pick.setInputFiles({ name: 'signed.pdf', mimeType: 'application/pdf', buffer: signed }); await expect(visitor.getByText(/has not been changed|was not changed|matches/i).first()).toBeVisible();
  const changed = Buffer.concat([signed, Buffer.from('\n% x')]); await pick.setInputFiles({ name: 'changed.pdf', mimeType: 'application/pdf', buffer: changed }); await expect(visitor.getByText(/changed after|was changed|not find|do not know|no match/i).first()).toBeVisible();
  const f = await envelope(page, 'Called off', [{ name: 'Ben Okafor', email: b }]); await call(page, 'POST', `/envelopes/${f.id}/send`, { revision: f.revision, sendAt: null }); const ben = await open(browser), link = await signPath(b); await call(page, 'POST', `/envelopes/${f.id}/void`, { reason: 'Wrong price' });
  await ben.goto(link); await expect(ben.getByRole('heading', { name: 'This request was cancelled' })).toBeVisible(); await expect(ben.getByText('You can close this page now.')).toBeVisible(); await check(ben, 'cancelled link');
});
test('a new customer: sign up, a forgotten password, two factor login and leaving', async ({ page }) => {
  const email = `e2e-${randomUUID()}@example.test`, login = async (password: string) => { await page.goto('/login'); await page.getByLabel('Email').fill(email); await page.getByLabel('Password').fill(password); await page.getByRole('button', { name: 'Log in', exact: true }).click(); };
  await page.goto('/signup'); await page.getByLabel('Name').fill('Iris Novak'); await page.getByLabel('Email').fill(email); await page.getByLabel('Password').fill(PASSWORD); await page.getByRole('button', { name: /^(Create|Sign up)/ }).click();
  const first = await mailToken(email); await page.goto(`/verify-email#token=${first}`); await page.getByRole('button', { name: 'Confirm email' }).click(); await expect(page.getByText(/confirmed/i).first()).toBeVisible();
  await page.context().clearCookies(); await page.goto('/forgot-password'); await page.getByLabel('Email').fill(email); await page.getByRole('button', { name: /link/i }).click();
  let token = first; await expect(async () => { token = await mailToken(email); expect(token).not.toBe(first); }).toPass(); await page.goto(`/reset-password#token=${token}`); await page.getByLabel('New password').fill('a brand new password'); await page.getByRole('button', { name: 'Change password' }).click(); await expect(page.getByText(/changed|new password/i).first()).toBeVisible();
  await page.context().clearCookies(); await login(PASSWORD); await expect(page.getByRole('alert').first()).toBeVisible(); await login('a brand new password'); await expect(page).toHaveURL(/dashboard/);
  await page.goto('/settings'); await page.getByRole('button', { name: 'Turn on', exact: true }).click(); const secret = (await page.locator('code').first().textContent())!; await page.getByLabel('6 digit code').fill(totp(secret)); await page.getByRole('button', { name: 'Confirm', exact: true }).click(); await expect(page.getByText('Save these recovery codes')).toBeVisible(); const code = (await page.locator('ul.font-mono li').first().textContent())!;
  await page.context().clearCookies(); await login('a brand new password'); await page.getByLabel(/code/i).fill(code); await page.getByRole('button', { name: /^(Log in|Continue|Confirm)/ }).click(); await expect(page).toHaveURL(/dashboard/);
  await page.goto('/'); await expect(page.getByRole('banner').getByRole('link', { name: 'Open app' })).toBeVisible();
  await page.goto('/settings'); await page.getByRole('button', { name: 'Delete account' }).click(); await page.getByLabel('Type your email address').fill(email); await page.getByLabel('Password', { exact: true }).last().fill('a brand new password'); await page.getByRole('button', { name: 'Delete in 14 days' }).click(); await expect(page.getByRole('heading', { name: 'Your account will be deleted' })).toBeVisible(); await page.getByRole('button', { name: 'Keep my account' }).click(); await expect(page.getByRole('heading', { name: 'Delete your account' })).toBeVisible();
  await page.getByRole('button', { name: 'Account menu' }).click(); await page.getByRole('menuitem', { name: 'Log out' }).click(); await expect(page).toHaveURL(/login/); await expect(page.getByRole('navigation', { name: 'More' }).getByRole('link', { name: 'What is new' })).toBeVisible(); await page.goto('/'); await expect(page.getByRole('banner').getByRole('link', { name: 'Log in' })).toBeVisible();
});
test('roles: admin, member, viewer and someone from outside', async ({ browser }) => {
  test.setTimeout(90_000);
  const owner = await open(browser); await account(owner); const e = await envelope(owner, 'Board minutes', [{ name: 'Ana Ruiz', email: someone() }]), doc = e.documents[0]!.id;
  const may = { ADMIN: { read: 200, team: 200, send: 200 }, MEMBER: { read: 404, team: 403, send: 200 }, VIEWER: { read: 404, team: 403, send: 403 } } as const;
  for (const [role, want] of Object.entries(may)) {
    const p = await open(browser), email = await account(p, `Role ${role.toLowerCase()}`); await call(owner, 'POST', '/team/invites', { email, role }); let token = '';
    await expect(async () => { const { messages } = await (await fetch(`http://localhost:8026/api/v1/search?query=${encodeURIComponent(`to:"${email}" subject:"invited you"`)}`)).json(); token = /invite#token=([\w-]+)/.exec((await (await fetch(`http://localhost:8026/api/v1/message/${messages[0].ID}`)).json()).Text)![1]!; }).toPass();
    await p.goto(`/invite#token=${token}`); await p.getByRole('button', { name: 'Join the team' }).click(); await expect(p).toHaveURL(/dashboard/);
    const got = { read: (await p.request.get(`/api/documents/${doc}`)).status(), team: (await p.request.patch('/api/admin/settings', { headers: H, data: {} })).status(), send: (await p.request.post('/api/envelopes', { headers: H, data: { documentId: (await p.request.post('/api/documents', { headers: H, multipart: { file: { name: 'x.pdf', mimeType: 'application/pdf', buffer: await pdf() } } }).then(async (r) => (r.ok() ? ((await r.json()) as { id: string }).id : doc))) } })).status() };
    expect.soft(got, role).toEqual(want);
    await expect(p.getByRole('button', { name: 'Import a file' })).toHaveCount(role === 'VIEWER' ? 0 : 1); await p.close();
  }
  const outsider = await open(browser); await account(outsider, 'Outside person'); for (const path of [`/documents/${doc}`, `/documents/${doc}/file?kind=original`, `/envelopes/${e.id}`]) expect((await outsider.request.get(`/api${path}`)).status(), path).toBe(404);
  await outsider.goto(`/documents/${doc}`); await expect(outsider.getByRole('heading', { name: 'We could not find this document' })).toBeVisible();
});
test('pages at twice the size, on a tablet and a phone', async ({ browser }) => {
  test.setTimeout(120_000);
  for (const [name, o] of [['200 percent', { ...BASE, viewport: { width: 720, height: 450 }, deviceScaleFactor: 2 }], ['tablet', { ...BASE, ...devices['iPad Mini'], browserName: undefined }], ['phone', PHONE]] as [string, BrowserContextOptions][]) {
    const p = await open(browser, o as BrowserContextOptions); await account(p); const e = await envelope(p, 'A rather long subject for a small screen that has to fit', [{ name: 'Ana Ruiz', email: someone() }]);
    for (const path of ['/dashboard', '/documents', '/envelopes', '/templates', '/contacts', '/signatures', '/settings', `/envelopes/${e.id}`]) {
      await p.goto(path); await expect(p.getByRole('heading', { level: 1 }).first()).toBeVisible(); await settled(p);
      expect.soft(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${name}`).toBeLessThanOrEqual(0);
    }
    await p.context().close();
  }
});
test('proposal pictures have a caption, and the calculator starts from an example', async ({ page }) => {
  await account(page); const p = await call(page, 'POST', '/proposals'), tools = page.getByRole('complementary', { name: 'Proposal tools' }); await page.goto(`/proposals/${p.id}`);
  const chooser = page.waitForEvent('filechooser'); await tools.getByRole('button', { name: 'Picture', exact: true }).click(); await (await chooser).setFiles({ name: 'plan.png', mimeType: 'image/png', buffer: await readFile('src/app/apple-icon.png') });
  await page.getByLabel('Caption', { exact: true }).fill('The plan of the house'); await tools.getByRole('button', { name: 'Calculator', exact: true }).click(); await page.getByRole('button', { name: 'More customers' }).click(); await expect(page.getByLabel('Title', { exact: true }).last()).toHaveValue('What new customers could bring in'); await expect(page.getByText('All changes saved')).toBeVisible();
  await expect.poll(async () => JSON.stringify(await call(page, 'GET', `/proposals/${p.id}`))).toContain('The plan of the house'); await check(page, 'proposal editor');
});
test('the example of a webhook message fits on a phone', async ({ browser }) => {
  const p = await open(browser, PHONE); await account(p); await p.goto('/developers'); await p.getByRole('button', { name: 'New webhook' }).click(); await p.getByText('What a message looks like').click(); await expect(p.getByLabel('Example message')).toBeVisible();
  const dialog = p.getByRole('dialog'); expect(await dialog.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0); await check(p, 'webhook on a phone');
});
test('a signing link still opens after the first try fails', async ({ browser }) => {
  const page = await open(browser); await account(page); const a = someone(), e = await envelope(page, 'Second try', [{ name: 'Ana Ruiz', email: a }]); await call(page, 'POST', `/envelopes/${e.id}/send`, { revision: e.revision, sendAt: null });
  const p = await open(browser, PHONE); await p.route('**/api/sign/**', (r) => r.abort()); await p.goto(await signPath(a)); await expect(p.getByRole('heading', { name: 'We could not open this' })).toBeVisible(); expect(p.url()).not.toContain('token');
  await p.getByRole('button', { name: 'Try again' }).click(); await expect(p.getByRole('heading', { name: 'We could not open this' })).toBeVisible();
  await p.unrouteAll(); await p.getByRole('button', { name: 'Try again' }).click(); await expect(p.getByLabel('I agree to sign electronically')).toBeVisible();
});
