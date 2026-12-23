import AxeBuilder from '@axe-core/playwright';
import { createHash } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { type Browser, type BrowserContextOptions, devices, expect, type Page, test } from '@playwright/test';
import { account, addPeople, drawSignature, guestPath, pdf, placeFor, settled, signPath, someone, uploadPdf, sent } from './helpers';

const BASE = { baseURL: process.env.E2E_URL ?? 'http://localhost:3210' }, H = { Origin: BASE.baseURL };
const DESKTOP: BrowserContextOptions = { ...BASE, viewport: { width: 1440, height: 900 } }, TABLET: BrowserContextOptions = { ...BASE, viewport: { width: 768, height: 1024 } }, PHONE: BrowserContextOptions = { ...BASE, ...devices['Pixel 7'], viewport: { width: 390, height: 844 } };
const open = async (b: Browser, o: BrowserContextOptions = DESKTOP) => (await b.newContext(o)).newPage();
const shot = async (page: Page, name: string) => { await page.waitForTimeout(600); await page.screenshot({ path: `e2e/shots/p6-${name}.png` }); };
async function check(page: Page, name: string) {
  await page.waitForTimeout(500); await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect.soft(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target + ' ' + n.any.map((a) => a.message)).slice(0, 3)}`)).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}

test('a signer starts on a phone and finishes on another device', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser), to = someone(); await account(page);
  await page.goto('/dashboard'); await uploadPdf(page, await pdf(), 'Harbour lease.pdf');
  await page.getByRole('button', { name: 'Send to others' }).click(); await expect(page).toHaveURL(/\/envelopes\//);
  await addPeople(page, [{ name: 'Priya Nair', email: to }]); await expect(page.getByText('All changes saved')).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click(); await expect(page.locator('[data-page="1"] canvas')).toBeVisible();
  await placeFor(page, 'Priya Nair', ['Signature', 'Text']); await page.getByLabel('Label').fill('Job title');
  await page.getByRole('button', { name: 'Next', exact: true }).click(); await page.getByRole('button', { name: 'Send now' }).click(); await sent(page);
  await expect(page.getByText('Waiting for Priya Nair')).toBeVisible();

  const phone = await open(browser, PHONE), link = await signPath(to);
  await phone.goto(link); await phone.getByLabel('I agree to sign electronically').check(); await phone.getByRole('button', { name: 'Continue' }).click();
  await phone.getByRole('button', { name: 'Start' }).click(); await phone.getByRole('button', { name: 'Sign', exact: true }).click(); await drawSignature(phone);
  await phone.getByRole('textbox', { name: 'Job title' }).fill('Harbour master');
  await expect(phone.getByText('Saved. You can finish later')).toBeVisible();
  await shot(phone, 'finish-later'); await check(phone, 'finish later');
  // A lost connection says so, and what was typed then is saved once the connection is back.
  await phone.context().setOffline(true); await phone.getByRole('textbox', { name: 'Job title' }).fill('Harbour manager'); await expect(phone.getByText('Not saved yet')).toBeVisible();
  await phone.context().setOffline(false); await expect(phone.getByText('Saved. You can finish later')).toBeVisible({ timeout: 15_000 });
  await phone.context().close();

  const laptop = await open(browser); await laptop.goto(link);
  await expect(laptop.getByText('2 of 2')).toBeVisible();
  await expect(laptop.getByText('Harbour manager')).toBeAttached();
  await shot(laptop, 'finish-later-laptop');
  await laptop.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(laptop.getByRole('heading', { name: /Signed|Everyone is done/ })).toBeVisible();
});

test('a screen that breaks shows a way on, and the menu keeps working', async ({ browser }) => {
  const page = await open(browser); await account(page);
  let broken = true;
  await page.route('**/api/contacts*', (r) => (broken ? r.fulfill({ json: { items: [null], total: 1 } }) : r.continue()));
  await page.goto('/contacts');
  await expect(page.getByRole('heading', { name: 'This page stopped working' })).toBeVisible();
  await shot(page, 'crash'); await check(page, 'crash page');
  broken = false;
  await page.getByRole('link', { name: 'Templates' }).click(); await expect(page.getByRole('heading', { name: 'Make your first template' })).toBeVisible();
});

for (const theme of ['light', 'dark']) test(`pages do not jump while they load, ${theme}`, async ({ browser }) => {
  test.setTimeout(120_000);
  const first = await open(browser); await account(first);
  for (const n of ['Consulting agreement for the northern region 2027', 'Consulting agreement for the northern region 2028', 'Order form']) expect((await first.request.post('/api/documents', { headers: H, multipart: { file: { name: `${n}.pdf`, mimeType: 'application/pdf', buffer: await pdf() } } })).ok()).toBe(true);
  // The theme belongs to the account, so it is chosen where people choose it.
  if (theme === 'dark') { await first.goto('/settings'); await Promise.all([first.waitForResponse((r) => r.request().method() !== 'GET' && r.url().includes('/api/')), first.getByRole('button', { name: 'Dark' }).click()]); await expect(first.locator('html')).toHaveClass(/dark/); }
  const state = await first.context().storageState(), seen: string[] = [];
  for (const [size, o] of [['desktop', DESKTOP], ['tablet', TABLET], ['phone', PHONE]] as const) await Promise.all(['/dashboard', '/documents', '/envelopes', '/sales', '/bulk', '/templates', '/contacts', '/proposals', '/negotiations', '/contracts', '/settings/apps'].map(async (path) => {
    const p = await open(browser, { ...o, storageState: state });
    // A slow server makes every late arrival visible.
    await p.route('**/api/**', async (r) => { await new Promise((x) => setTimeout(x, 150 + Math.random() * 350)); await r.continue().catch(() => {}); });
    await p.addInitScript(() => { const w = window as unknown as { cls: number; why: string[] }; w.cls = 0; w.why = []; new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean; sources: { node?: Element }[] }[]) if (!e.hadRecentInput) { w.cls += e.value; w.why.push(`${e.value.toFixed(3)} ${e.sources.map((s) => (s.node?.className ?? s.node?.nodeName ?? '').toString().slice(0, 50)).slice(0, 2).join(' + ')}`); } }).observe({ type: 'layout-shift', buffered: true }); });
    await p.goto(path); await p.waitForTimeout(2500); await settled(p);
    const { cls, why } = await p.evaluate(() => { const w = window as unknown as { cls: number; why: string[] }; return { cls: w.cls, why: w.why }; });
    expect(await p.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(theme === 'dark'); seen.push(`${size} ${path} ${cls.toFixed(3)}`); expect.soft(cls, `${size} ${path}: ${why.join(' | ')}`).toBeLessThan(0.1);
    if (['/dashboard', '/documents'].includes(path)) await shot(p, `load-${theme}-${size}${path.replace('/', '-')}`);
    await p.context().close();
  }));
  console.log(seen.join('\n'));
});

const add = async (page: Page, name: string) => { const r = await page.request.post('/api/documents', { headers: H, multipart: { file: { name: `${name}.pdf`, mimeType: 'application/pdf', buffer: await pdf() } } }); expect(r.ok()).toBe(true); return ((await r.json()) as { id: string }).id; };

test('first steps, the sample and undo after sending', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser), to = someone(); await account(page); await page.goto('/dashboard');
  await expect(page.getByText('0 of 5 done')).toBeVisible(); await shot(page, 'first-steps'); await check(page, 'first steps');
  await page.getByRole('button', { name: 'Try it' }).click(); await expect(page).toHaveURL(/\/documents\//); await expect(page.locator('[data-page="1"] canvas')).toBeVisible(); await shot(page, 'sample');
  await page.getByRole('button', { name: 'Send to others' }).click(); await expect(page).toHaveURL(/\/envelopes\//);
  await addPeople(page, [{ name: 'Priya Nair', email: to }]); await expect(page.getByText('All changes saved')).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click(); await expect(page.locator('[data-page="1"] canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  // Look at it as the signer before anything goes out.
  await page.getByRole('button', { name: 'Preview' }).click(); const d = page.getByRole('dialog', { name: 'Preview' });
  await expect(d.locator('[data-page="1"] canvas')).toBeVisible(); await shot(page, 'preview'); await check(page, 'preview');
  await d.getByLabel('I agree to sign electronically').check(); await d.getByRole('button', { name: 'Continue' }).click(); await d.getByRole('button', { name: 'Start' }).click(); await d.getByRole('button', { name: 'Sign', exact: true }).click(); await drawSignature(page);
  await d.getByRole('button', { name: 'Finish and sign' }).click(); await expect(d.getByText('That is the whole way')).toBeVisible(); await d.getByRole('button', { name: 'Close preview' }).last().click();
  await page.getByRole('button', { name: 'Send now' }).click();
  const undo = page.getByRole('button', { name: /^Undo/ }); await expect(undo).toBeVisible(); await shot(page, 'undo'); await undo.click();
  await expect(page.getByText('Taken back. Nothing was sent.')).toBeVisible(); await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeVisible();
  await page.waitForTimeout(9500);
  const mail = async () => ((await (await fetch(`http://localhost:8026/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json()) as { messages: unknown[] }).messages.length;
  expect(await mail()).toBe(0);
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Send now' }).click(); await sent(page); await signPath(to); await page.waitForTimeout(1500); expect(await mail()).toBe(1);
});

test('several files at once', async ({ browser }) => {
  const page = await open(browser), phone = await open(browser, PHONE); await account(page);
  for (const n of ['Lease one', 'Lease two', 'Order form']) await add(page, n);
  await page.request.post('/api/folders', { headers: H, data: { name: 'Leases', kind: 'DOCUMENT', shared: false } });
  await page.goto('/documents'); for (const n of ['Lease one', 'Lease two']) await page.getByLabel(`Choose ${n}`, { exact: true }).check();
  const bar = page.getByRole('region', { name: 'Chosen documents' }); await expect(bar.getByText('2 chosen')).toBeVisible(); await shot(page, 'many'); await check(page, 'many');
  const [file] = await Promise.all([page.waitForEvent('download'), bar.getByRole('button', { name: 'Download' }).click()]); expect(file.suggestedFilename()).toBe('Documents.zip');
  await bar.getByRole('button', { name: 'Move or tag' }).click(); await page.getByLabel('Folder', { exact: true }).selectOption({ label: 'Leases' }); await page.getByLabel('Add tags').fill('2027'); await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Changed 2 documents.')).toBeVisible(); await expect(page.getByRole('button', { name: /Leases\s*2/ })).toBeVisible();
  await phone.context().addCookies(await page.context().cookies()); await phone.goto('/documents'); await phone.getByLabel('Choose Lease one', { exact: true }).check(); await shot(phone, 'many-phone'); await check(phone, 'many phone');
  await page.getByLabel('Choose all on this page').check(); await bar.getByRole('button', { name: 'Delete' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Deleted 3 documents.')).toBeVisible(); await expect(page.getByText('Your documents will live here')).toBeVisible();
});

test('pins, favourites, shortcuts and ready made templates', async ({ browser }) => {
  const page = await open(browser); await account(page); await page.goto('/templates');
  for (const n of ['Mutual non disclosure agreement', 'Home lease agreement']) { await page.getByRole('button', { name: /^(Ready made|Use a ready made one)$/ }).first().click(); if (n.startsWith('Home')) { await shot(page, 'ready'); await check(page, 'ready made'); } await page.getByRole('button', { name: `Add ${n}` }).click(); await expect(page).toHaveURL(/\/envelopes\//); await expect(page.getByLabel(/^Role 1|^Role name/).first()).toBeVisible(); await page.goto('/templates'); }
  const cards = page.getByRole('button', { name: /^Use / }); await expect(cards.first()).toHaveAccessibleName('Use Home lease agreement');
  await page.getByRole('button', { name: 'Keep Mutual non disclosure agreement at the top' }).click(); await expect(cards.first()).toHaveAccessibleName('Use Mutual non disclosure agreement'); await shot(page, 'templates');
  const nav = page.getByRole('navigation', { name: 'Main' }); await nav.getByRole('button', { name: 'More', exact: true }).click(); await nav.getByRole('link', { name: 'Contacts' }).hover(); await nav.getByRole('button', { name: 'Pin Contacts to the top' }).click();
  await expect(nav.getByText('Pinned')).toBeVisible(); await expect(nav.getByRole('link').first()).toHaveText('Contacts'); await page.reload(); await expect(nav.getByRole('link').first()).toHaveText('Contacts');
  await page.locator('h1').click(); await page.keyboard.press('?'); const help = page.getByRole('dialog', { name: 'Help and shortcuts' }); await expect(help).toBeVisible(); await shot(page, 'help'); await check(page, 'help'); await page.keyboard.press('Escape'); await expect(help).toBeHidden();
  await page.keyboard.press('g'); await page.keyboard.press('f'); await expect(page).toHaveURL(/\/documents$/);
  await page.keyboard.press('Control+k'); await page.keyboard.type('g?f'); await expect(page).toHaveURL(/\/documents$/); await expect(help).toBeHidden(); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Help and shortcuts' }).click(); await help.getByText('Use single key shortcuts').click(); await page.keyboard.press('Escape'); await page.locator('h1').click(); await page.keyboard.press('?'); await expect(help).toBeHidden();
});

test('dark colours on every main page', async ({ browser }) => {
  test.setTimeout(180_000);
  const page = await open(browser); await account(page); const id = await add(page, 'Consulting agreement'); await page.request.post('/api/templates/ready/nda', { headers: H, data: {} });
  const env = (await (await page.request.post('/api/envelopes', { headers: H, data: { documentId: await add(page, 'Order form') } })).json()) as { id: string };
  const pr = (await (await page.request.post('/api/proposals', { headers: H, data: {} })).json()) as { id: string };
  await page.goto('/settings'); await page.getByRole('button', { name: 'Dark' }).click(); await expect(page.locator('html')).toHaveClass(/dark/); await page.waitForTimeout(300);
  const phone = await open(browser, PHONE); await phone.context().addCookies(await page.context().cookies());
  const paths = ['/dashboard', '/documents', '/envelopes', '/inbox', '/templates', '/bulk', '/forms', '/contacts', '/signatures', '/proposals', '/reviews', '/rooms', '/contracts', '/catalogue', '/sales', '/team', '/reports', '/automations', '/integrations', '/developers', '/brand', '/billing', '/settings', '/settings/security', '/settings/data', `/documents/${id}`, `/envelopes/${env.id}`, ...(pr.id ? [`/proposals/${pr.id}`] : [])];
  const see = async (p: Page, list: string[], kind: string) => { for (const x of list) { await p.goto(x); await expect(p.locator('h1').first()).toBeAttached(); await p.waitForLoadState('networkidle'); const name = `dark-${kind}-${x.slice(1).replaceAll('/', '-').replace(/[0-9a-f-]{36}/, 'open')}`; await shot(p, name); await check(p, name); expect.soft(await p.locator('html').getAttribute('class')).toContain('dark'); } };
  const third = Math.ceil(paths.length / 3), tab = () => page.context().newPage();
  await Promise.all([see(await tab(), paths.slice(0, third), 'wide'), see(await tab(), paths.slice(third, 2 * third), 'wide'), see(await tab(), paths.slice(2 * third), 'wide'), see(phone, paths.filter((_, i) => i % 3 === 0 || i > 24), 'phone')]);
  // Logging out leaves the dark behind: the website is always light.
  await page.goto('/'); await expect(page.locator('html')).not.toHaveClass(/dark/);
});

test('a signer asks, reads and accepts, and brings a witness, in Bangla', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await open(browser), to = someone(), witness = someone(), sender = await account(page);
  await page.goto('/dashboard'); await uploadPdf(page, await pdf([{ w: 595, h: 842 }, { w: 595, h: 842 }, { w: 595, h: 842 }]), 'House rules.pdf');
  await page.getByRole('button', { name: 'Send to others' }).click(); await expect(page).toHaveURL(/\/envelopes\//);
  await addPeople(page, [{ name: 'Rahim Uddin', email: to }]);
  await page.getByLabel('Everyone has to read and accept House rules').check();
  await page.getByRole('button', { name: /More options/ }).first().click();
  await page.getByText('Needs a witness, who signs after them').click(); await page.getByLabel('Language').selectOption('bn');
  await expect(page.getByText('All changes saved')).toBeVisible(); await shot(page, 'witness-people'); await check(page, 'witness people');
  await page.getByRole('button', { name: 'Next', exact: true }).click(); await expect(page.locator('[data-page="1"] canvas')).toBeVisible();
  await placeFor(page, 'Rahim Uddin', ['Signature']); await placeFor(page, 'Witness of Rahim Uddin', ['Signature']);
  await shot(page, 'witness-fields');
  await page.getByRole('button', { name: 'Next', exact: true }).click(); await expect(page.getByText('Named by the signer while signing')).toBeVisible(); await shot(page, 'witness-review');
  await page.getByRole('button', { name: 'Send now' }).click(); await sent(page);

  const s = await open(browser, PHONE), link = await signPath(to, /স্বাক্ষরের জন্য/);
  await s.goto(link); await expect(s.locator('html')).toHaveAttribute('lang', 'bn'); await shot(s, 'bn-consent'); await check(s, 'Bangla consent');
  await s.getByLabel('আমি ইলেকট্রনিকভাবে স্বাক্ষর করতে সম্মত').check(); await s.getByRole('button', { name: 'এগিয়ে যান' }).click();
  await s.getByRole('button', { name: 'প্রশ্ন করুন' }).click(); await s.getByLabel('আপনার প্রশ্ন').fill('পোষা প্রাণী রাখা যাবে?'); await s.getByRole('button', { name: 'প্রশ্ন পাঠান' }).click();
  await expect(s.getByText('পোষা প্রাণী রাখা যাবে?')).toBeVisible(); await shot(s, 'bn-ask'); await check(s, 'Bangla question'); await s.keyboard.press('Escape');

  // The sender answers in the app and the signer sees it.
  await page.reload(); await expect(page.getByText('পোষা প্রাণী রাখা যাবে?')).toBeVisible();
  await page.getByLabel('Answer Rahim Uddin').fill('Yes, one small pet.'); await page.getByRole('button', { name: 'Send answer' }).click();
  await expect(page.getByText('Yes, one small pet.').first()).toBeVisible(); await shot(page, 'questions'); await check(page, 'questions');
  expect(sender).toBeTruthy();

  await s.getByRole('button', { name: 'শুরু করুন' }).click(); await s.getByRole('button', { name: 'স্বাক্ষর করুন', exact: true }).click();
  const box = (await s.getByLabel('আঁকার জায়গা').boundingBox())!;
  await s.mouse.move(box.x + 40, box.y + 80); await s.mouse.down(); for (let i = 1; i <= 30; i++) await s.mouse.move(box.x + 40 + i * 7, box.y + 80 + Math.sin(i / 2) * 30); await s.mouse.up();
  await s.getByRole('button', { name: 'স্বাক্ষর সংরক্ষণ করুন' }).click();
  await expect(s.getByText('House rules শেষ পাতা পর্যন্ত পড়ুন, তারপর গ্রহণ করুন।')).toBeVisible(); await shot(s, 'bn-read');
  for (let i = 0; i < 12 && await s.getByRole('button', { name: 'পরের অংশ' }).isVisible(); i++) { await s.getByRole('button', { name: 'পরের অংশ' }).click(); await s.waitForTimeout(700); }
  await s.getByLabel('আমি House rules পড়েছি ও গ্রহণ করছি').click();
  await expect(s.getByRole('heading', { name: 'আপনার সাক্ষী কে?' })).toBeVisible(); await shot(s, 'bn-witness'); await check(s, 'Bangla witness');
  await s.getByRole('button', { name: 'শেষ করে স্বাক্ষর করুন' }).click(); await expect(s.getByRole('alert').first()).toBeVisible();
  await s.getByLabel('আপনার সাক্ষীর নাম').fill('Sadia Islam'); await s.getByLabel('আপনার সাক্ষীর ইমেইল').fill(witness);
  await s.getByRole('button', { name: 'শেষ করে স্বাক্ষর করুন' }).click(); await expect(s.getByRole('heading', { name: /স্বাক্ষরিত/ })).toBeVisible(); await shot(s, 'bn-done');

  const w = await open(browser); await w.goto(await signPath(witness, /মনোনীত/));
  await expect(w.getByText('আপনি Rahim Uddin-এর সাক্ষী', { exact: false })).toBeVisible(); await shot(w, 'bn-witness-sign');
});

const set = (key: string, value: unknown) => fetch('http://127.0.0.1:12120/__set', { method: 'POST', body: JSON.stringify({ key, value }) });
const post = async <T,>(p: Page, method: string, path: string, data: object = {}): Promise<T> => { const r = await p.request.fetch(`/api${path}`, { method, data, headers: H }); expect(r.ok(), `${method} ${path} ${r.status()}`).toBe(true); return (r.status() === 204 ? null : await r.json()) as T; };

test('AI answers with passages: a document, our rules, every file, and a signer', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await open(browser), to = someone(), mark = `Quayside${Date.now()}`; await account(page);
  const d = await PDFDocument.create(); d.addPage([595, 842]); const p2 = d.addPage([595, 842]); p2.drawText(`${mark}: either side can end this lease with 60 days of notice.`, { x: 50, y: 760, size: 11 });
  const bytes = Buffer.from(await d.save()), key = `ai:${createHash('sha256').update(bytes).digest('hex')}`, quote = 'can end this lease with 60 days of notice', dialog = page.getByRole('dialog');
  await page.goto('/settings'); await page.getByText('Use AI', { exact: true }).click(); await page.getByText('Let signers ask', { exact: true }).click(); await expect(page.getByText('Signers can ask questions now.')).toBeVisible(); await check(page, 'AI settings');
  await page.goto('/contracts'); await page.getByRole('button', { name: 'Our rules' }).click(); await dialog.getByRole('button', { name: 'Use four common rules' }).click(); await expect(dialog.getByText('Payment time')).toBeVisible(); await shot(page, 'rules'); await check(page, 'rules');
  await dialog.getByRole('button', { name: 'Add a rule' }).click(); await dialog.getByLabel('Name', { exact: true }).fill('Notice'); await dialog.getByLabel('What we accept').fill('We can leave with 30 days of notice.'); await dialog.getByRole('button', { name: 'Save rule' }).click(); await expect(dialog.getByText('We can leave with 30 days')).toBeVisible(); await page.keyboard.press('Escape');

  await page.goto('/dashboard'); await uploadPdf(page, bytes, 'Quayside lease.pdf');
  await set(key, { data: { answered: true, answer: 'Either side can end it with 60 days of notice.', passages: [{ quote, page: 2 }] } });
  await page.getByRole('button', { name: /^Ask AI/ }).click(); await dialog.getByRole('button', { name: 'Ask', exact: true }).first().click(); await dialog.getByLabel('Your question').fill('How can we end this?'); await dialog.getByLabel('Your question').press('Enter');
  await expect(dialog.getByText(`Page 2: “${quote}”`)).toBeVisible({ timeout: 15_000 }); await shot(page, 'ai-ask'); await check(page, 'AI ask');
  await set(key, { data: { items: [{ rule: 5, status: 'differs', why: 'It asks for 60 days.', wording: 'We can end this lease with 30 days of notice.', quote, page: 2 }, { rule: 1, status: 'missing', why: 'Nothing about invoices.', wording: 'Invoices are due after 30 days.', quote: '', page: 1 }, { rule: 2, status: 'ok', why: 'No renewal.', wording: '', quote, page: 2 }] } });
  await dialog.getByRole('button', { name: 'Your rules' }).click(); await dialog.getByRole('button', { name: 'Compare with our rules' }).click(); await expect(dialog.getByText('We can end this lease with 30 days of notice.')).toBeVisible({ timeout: 15_000 }); await shot(page, 'ai-review'); await check(page, 'AI review');
  await page.setViewportSize({ width: 390, height: 844 }); await shot(page, 'ai-review-phone'); await check(page, 'AI review, phone'); await page.setViewportSize({ width: 1440, height: 900 }); await page.keyboard.press('Escape');

  await set(`ai-text:${mark}`, { data: { answered: true, answer: 'The Quayside lease can be ended with 60 days of notice.', passages: [{ source: 1, quote }] } });
  await page.goto('/contracts'); await page.getByLabel('Question for all your files').fill(`Which leases have notice, like ${mark}?`); await page.getByLabel('Question for all your files').press('Enter');
  await expect(page.getByRole('link', { name: 'Quayside lease' })).toBeVisible({ timeout: 15_000 }); await shot(page, 'ai-all'); await check(page, 'ask all files');
  await page.setViewportSize({ width: 390, height: 844 }); await shot(page, 'ai-all-phone'); await check(page, 'ask all files, phone');

  const doc = (await post<{ items: { id: string }[] }>(page, 'GET', '/documents')).items[0]!, env = await post<{ id: string; revision: number }>(page, 'POST', '/envelopes', { documentId: doc.id });
  const ready = await post<{ revision: number; recipients: { id: string }[]; documents: { id: string }[] }>(page, 'PUT', `/envelopes/${env.id}`, { revision: env.revision, title: 'Quayside lease', message: '', expiryDays: 30, reminderDays: null, recipients: [{ id: null, name: 'Priya Nair', email: to, role: 'APPROVER', step: 1 }] });
  await post(page, 'POST', `/envelopes/${env.id}/send`, { revision: ready.revision });
  const s = await open(browser, PHONE); await s.goto(await signPath(to));
  await set(key, { data: { summary: 'A lease for the quayside.', points: [{ text: 'You can leave with 60 days of notice.', quote, page: 2 }] } });
  await s.getByRole('button', { name: 'Ask about this document' }).click(); await shot(s, 'signer-ai-start'); await s.getByRole('button', { name: 'Sum it up' }).click(); await expect(s.getByText('A lease for the quayside.')).toBeVisible({ timeout: 15_000 });
  await set(key, { data: { answered: false, answer: '', passages: [] } });
  await s.getByLabel('Your question').fill('Can I keep a dog?'); await s.getByRole('button', { name: 'Ask', exact: true }).click(); await expect(s.getByText('We could not find an answer in this document. Ask Maya Collins instead.')).toBeVisible({ timeout: 15_000 }); await shot(s, 'signer-ai'); await check(s, 'signer AI');
  await s.getByRole('button', { name: `Page 2: “${quote}”` }).click(); await expect(s.getByText('2 / 2')).toBeVisible();
});

test('call notes become a proposal with catalogue prices and the discount limit', async ({ browser }) => {
  const page = await open(browser); await account(page); await post(page, 'PATCH', '/admin/settings', { aiEnabled: true });
  await post(page, 'POST', '/products', { name: 'Website design', unit: 'site', currency: 'USD', price: 240_000 }); await post(page, 'POST', '/products', { name: 'Yearly care', currency: 'USD', price: 9_900, every: 'month' });
  const mark = `Bright Dental ${Date.now()}`; await set(`ai-text:${mark}`, { data: { title: 'A new website for Bright Dental', sections: [{ heading: 'What you need', paragraphs: ['A site for two practices.'], bullets: ['Online booking'] }], lines: [{ product: 1, quantity: 2, discount: 10, optional: false }, { product: 2, quantity: 1, discount: 0, optional: true }] } });
  await page.goto('/proposals'); await page.getByRole('button', { name: 'Draft with AI' }).click(); const dialog = page.getByRole('dialog'); await expect(dialog.getByText('Add prices from the catalogue')).toBeVisible();
  await dialog.getByLabel('What is it about?').fill(`Call with ${mark}. Two sites, we promised 10 percent off.`); await dialog.getByRole('button', { name: 'Write a draft' }).click();
  await expect(dialog.getByText('Prices from your catalogue')).toBeVisible({ timeout: 15_000 }); await dialog.getByText('10% discount').scrollIntoViewIfNeeded(); await shot(page, 'ai-notes'); await check(page, 'notes to proposal');
  await dialog.getByRole('button', { name: 'Use this draft' }).click(); await expect(page).toHaveURL(/\/proposals\/[0-9a-f-]{36}/); await expect(page.getByText('$4,320.00').first()).toBeVisible(); await shot(page, 'ai-notes-proposal');
});

test('a calculator, a booking page and an invoice in Xero', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await open(browser), to = someone(), tools = page.getByRole('complementary', { name: 'Proposal tools' }), saved = () => expect(page.getByText('All changes saved')).toBeVisible(); await account(page);
  const { url } = await post<{ url: string }>(page, 'POST', '/integrations/xero/connect'), back = await page.request.get(`/api/integrations/callback?code=ok&state=${new URL(url).searchParams.get('state')}`, { maxRedirects: 0 }); expect(back.headers().location).toContain('connected=xero');
  await page.goto('/catalogue?tab=settings'); await page.getByLabel('Invoice for accepted proposals').selectOption('xero'); await page.getByLabel('Days until it is due').fill('21'); await page.getByRole('button', { name: 'Save', exact: true }).click(); await expect(page.getByText('Saved.')).toBeVisible(); await expect(page.getByLabel('Days until it is due')).toHaveValue('21'); await shot(page, 'invoice-settings'); await check(page, 'invoice settings');

  const p = await post<{ id: string; revision: number; content: { blocks: { type: string; items?: object[] }[] } }>(page, 'POST', '/proposals');
  await post(page, 'PUT', `/proposals/${p.id}`, { revision: p.revision, content: { ...p.content, title: 'Faster invoices for Harlow Studio', client: { name: 'Nora Lindqvist', email: to, company: 'Harlow Studio' }, blocks: p.content.blocks.map((b) => (b.type === 'pricing' ? { ...b, items: [{ id: crypto.randomUUID(), name: 'Set up', price: 120_000, quantity: 100 }, { id: crypto.randomUUID(), name: 'Training day', price: 60_000, quantity: 100, optional: true, on: false }] } : b)) } });
  await page.goto(`/proposals/${p.id}`); await tools.getByRole('button', { name: 'Calculator', exact: true }).click(); await tools.getByRole('button', { name: 'Meeting or page', exact: true }).click();
  const calc = page.getByRole('group', { name: 'Calculator 4', exact: true }), meet = page.getByRole('group', { name: 'Meeting or page 5', exact: true });
  await calc.getByRole('button', { name: 'Result', exact: true }).click(); await calc.getByLabel('Name', { exact: true }).last().fill('Months until it pays off'); await calc.getByLabel('Formula').last().fill('price / (A * C * 4)'); await expect(calc.getByText('“C” is not one of the numbers above')).toBeVisible();
  await calc.getByLabel('Formula').last().fill('price / (A * B * 4)'); await meet.getByLabel('Link').fill('https://evil.example/book'); await expect(meet.getByText(/^Works with Calendly/)).toBeVisible(); await meet.getByLabel('Link').fill('https://calendly.com/maya/intro?email=x'); await meet.getByLabel('Title').fill('Book a call with Maya');
  await saved(); await calc.scrollIntoViewIfNeeded(); await shot(page, 'calculator-edit'); await check(page, 'calculator editor');
  await page.getByRole('button', { name: 'Send', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Send now' }).click(); await expect(page.getByText('Not opened yet')).toBeVisible();

  const c = await open(browser, PHONE); let asked = '';
  await c.context().route('https://calendly.com/**', (r) => { asked = r.request().url(); return r.fulfill({ contentType: 'text/html', body: '<h1>Pick a time</h1>' }); });
  await c.goto(await guestPath(to, 'p')); await expect(c.getByText('$10,400.00')).toBeVisible(); await expect(c.getByText('1.5', { exact: true })).toBeVisible();
  await c.getByLabel('Hours spent on this each week', { exact: true }).fill('10'); await expect(c.getByText('$20,800.00')).toBeVisible(); await expect(c.getByText('0.8', { exact: true })).toBeVisible(); await c.getByLabel(/^Training day|Training day/).first().check(); await expect(c.getByText('1.1', { exact: true })).toBeVisible();
  await c.getByText('What this could save you').scrollIntoViewIfNeeded(); await shot(c, 'calculator-phone'); await check(c, 'calculator on a phone');
  expect(asked).toBe(''); await c.getByRole('button', { name: /Book a call with Maya/ }).click(); await expect(c.frameLocator('iframe[title="Book a call with Maya"]').getByText('Pick a time')).toBeVisible(); expect(asked).toBe('https://calendly.com/maya/intro?embed_type=Inline'); await shot(c, 'booking-phone');
  await c.getByRole('button', { name: 'Accept and sign' }).click(); await c.getByRole('button', { name: 'Add your signature' }).click(); await drawSignature(c); await c.getByLabel('I accept this proposal and agree to sign electronically').check(); await c.getByRole('dialog').getByRole('button', { name: 'Accept and sign' }).click();
  await expect(page.getByText(/^Invoice INV-/)).toBeVisible({ timeout: 20_000 }); await expect(page.getByRole('link', { name: 'Open in Xero' })).toHaveAttribute('href', /^https:\/\/go\.xero\.com\//); await page.getByText(/^Invoice INV-/).scrollIntoViewIfNeeded(); await shot(page, 'invoice'); await check(page, 'invoice');
});

test('two sides change a contract until both agree', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await open(browser), to = someone(), dialog = page.getByRole('dialog'); await account(page);
  await page.goto('/negotiations'); await expect(page.getByRole('heading', { name: 'Agree on the words before you sign' })).toBeVisible(); await check(page, 'no negotiations');
  await page.getByRole('button', { name: 'New negotiation' }).first().click(); await shot(page, 'negotiation-new'); await check(page, 'new negotiation'); await dialog.getByRole('button', { name: /Write or paste/ }).click(); await dialog.getByLabel('Name', { exact: true }).fill('Supply agreement');
  await dialog.getByLabel('Text (optional)').fill('# Supply agreement\nThis agreement is between Harbour Coffee and Lind Roasters.\n## Payment\nInvoices are due within 14 days.\n- Late invoices cost 5 percent each month\n- Prices stay the same for one year\n## Law\nThe law of France applies.'); await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { name: 'Supply agreement', level: 1 })).toBeVisible(); await expect(page.getByText('Only your team can see this')).toBeVisible();
  await page.getByRole('button', { name: 'More actions' }).click(); await page.getByRole('menuitem', { name: 'Edit the whole text' }).click(); await dialog.getByLabel('Text of the agreement').press('Control+End'); await page.keyboard.type('\nEither side can end this with 30 days of notice.'); await shot(page, 'negotiation-text'); await dialog.getByRole('button', { name: 'Save text' }).click(); await expect(page.getByText('Either side can end this')).toBeVisible();
  await page.getByRole('button', { name: 'Invite the other side' }).click(); await dialog.getByLabel('Name', { exact: true }).fill('Nora Lind'); await dialog.getByLabel('Email', { exact: true }).fill(to); await dialog.getByRole('button', { name: 'Send invite' }).click(); await expect(page.getByText('We emailed Nora Lind a private link.')).toBeVisible();
  await page.getByRole('button', { name: 'Write', exact: true }).click(); await dialog.getByLabel('Your comment').fill('We can go to 45 days, not more.'); await dialog.getByText('Only for my team').click(); await dialog.getByRole('button', { name: 'Save note' }).click(); await expect(page.getByText('We can go to 45 days, not more.')).toBeVisible();

  const nora = await open(browser, PHONE), theirs = nora.getByRole('dialog'); await nora.goto(await guestPath(to, 'n')); await expect(nora.getByRole('heading', { name: 'Supply agreement', level: 1 })).toBeVisible(); expect(nora.url()).not.toContain('token'); await expect(nora.getByText('We can go to 45 days')).toHaveCount(0); await shot(nora, 'negotiation-guest'); await check(nora, 'negotiation on a phone');
  await nora.getByRole('button', { name: 'Actions for part 4', exact: true }).click(); await nora.getByRole('menuitem', { name: 'Suggest other words' }).click(); await theirs.getByLabel('Text', { exact: true }).fill('Invoices are due within 60 days.'); await theirs.getByLabel('Why (optional)').fill('Our bank needs more time.'); await shot(nora, 'negotiation-suggest'); await check(nora, 'suggest on a phone'); await theirs.getByRole('button', { name: 'Save suggestion' }).click();
  await nora.getByRole('button', { name: 'Actions for part 5', exact: true }).click(); await nora.getByRole('menuitem', { name: 'Suggest to remove it' }).click(); await theirs.getByRole('button', { name: 'Save suggestion' }).click();
  await nora.getByRole('button', { name: 'Actions for part 8', exact: true }).click(); await nora.getByRole('menuitem', { name: 'Suggest a new part below' }).click(); await theirs.getByLabel('Text', { exact: true }).fill('A mediator is asked before any court.'); await theirs.getByRole('button', { name: 'Save suggestion' }).click();
  await expect(nora.getByText('3 suggestions only your side can see')).toBeVisible(); await shot(nora, 'negotiation-drafts'); await check(nora, 'drafts on a phone');
  await nora.getByRole('button', { name: /^Send to/ }).click(); await theirs.getByLabel('Message (optional)').fill('Three wishes from us.'); await theirs.getByRole('button', { name: 'Send', exact: true }).click(); await expect(nora.getByText('only your side can see')).toHaveCount(0);

  await expect(page.getByText('3 changes from Nora Lind wait for your answer')).toBeVisible({ timeout: 15_000 }); await shot(page, 'negotiation-changes'); await check(page, 'changes to answer');
  await page.evaluate(() => document.documentElement.classList.add('dark')); await page.waitForTimeout(400); await shot(page, 'negotiation-dark'); await check(page, 'changes, dark'); await page.evaluate(() => document.documentElement.classList.remove('dark'));
  const cards = page.getByRole('region', { name: 'Suggestion by Nora Lind' });
  await cards.filter({ hasText: '60' }).getByRole('button', { name: 'Refuse' }).click(); await expect(cards).toHaveCount(2); await cards.filter({ hasText: 'mediator' }).getByRole('button', { name: 'Accept' }).click(); await expect(cards).toHaveCount(1); await cards.first().getByRole('button', { name: 'Accept' }).click(); await expect(cards).toHaveCount(0);
  const pay = page.getByText('Invoices are due within 14 days.'); await pay.hover(); await page.getByRole('button', { name: 'Actions for part 4', exact: true }).click(); await page.getByRole('menuitem', { name: 'Suggest other words' }).click(); await dialog.getByLabel('Text', { exact: true }).fill('Invoices are due within 45 days.'); await shot(page, 'negotiation-edit'); await check(page, 'suggest'); await dialog.getByRole('button', { name: 'Save suggestion' }).click(); await page.getByRole('button', { name: 'Send to Nora Lind' }).click(); await dialog.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(nora.getByText(/^1 change from/)).toBeVisible({ timeout: 15_000 }); await nora.getByRole('button', { name: 'Accept' }).click(); await expect(nora.getByRole('heading', { name: 'Version 4' })).toBeVisible();
  await nora.getByRole('button', { name: 'I agree' }).click(); await check(nora, 'agree'); await theirs.getByRole('button', { name: 'I agree' }).click(); await expect(nora.getByText(/^You agreed/)).toBeVisible();
  await expect(page.getByText('Nora Lind agrees to this version')).toBeVisible({ timeout: 15_000 }); await page.getByRole('button', { name: 'Versions', exact: true }).click(); await page.getByRole('button', { name: /^Version 4/ }).click(); await expect(dialog.getByText('45')).toBeVisible(); await shot(page, 'negotiation-version'); await check(page, 'older version'); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'I agree' }).click(); await dialog.getByRole('button', { name: 'I agree' }).click(); await expect(page.getByText('Both sides agreed. The text is final.')).toBeVisible(); await shot(page, 'negotiation-agreed');
  await page.getByRole('button', { name: 'Prepare for signing' }).click(); await expect(page).toHaveURL(/\/documents\/[0-9a-f-]{36}/, { timeout: 20_000 }); await expect(page.locator('[data-page="1"] canvas')).toBeVisible();
  await page.goto('/negotiations'); await expect(page.getByText('Agreed', { exact: true })).toBeVisible(); await shot(page, 'negotiations'); await check(page, 'negotiations');

  await page.getByRole('button', { name: 'New negotiation' }).click(); await dialog.getByLabel('Choose a Word file or PDF').setInputFiles({ name: 'Lease.pdf', mimeType: 'application/pdf', buffer: await pdf() }); await expect(page.locator('[data-page="1"] canvas')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Comment on page 1' }).click(); await dialog.getByLabel('Your comment').fill('Ask about the deposit.'); await dialog.getByRole('button', { name: 'Send comment' }).click(); await expect(page.getByRole('button', { name: 'Comment on page 1 (1)' })).toBeVisible(); await shot(page, 'negotiation-pdf'); await check(page, 'PDF negotiation');
});
