import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContextOptions, expect, type Page, test } from '@playwright/test';
import { account, pdf, settled, uploadPdf } from './helpers';

const newPage = async (b: Browser, o: BrowserContextOptions) => (await b.newContext(o)).newPage();
const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/shots/${name}.png` });
async function check(page: Page, name: string) {
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target + ' ' + n.any.map((a) => a.message)).slice(0, 3)}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}
for (const [label, viewport] of [['desktop', { width: 1440, height: 1000 }], ['phone', { width: 390, height: 844 }]] as const) {
  test(`public pages on ${label}`, async ({ browser }) => {
    const page = await newPage(browser, { viewport, reducedMotion: 'reduce', baseURL: 'http://localhost:3210' });
    for (const path of ['/', '/login', '/signup', '/forgot-password', '/privacy', '/terms', '/verify', '/pricing', '/faq', '/help', '/contact', '/about', '/security', '/use-cases', '/demo', '/connected-apps', '/compare', '/status', '/refunds', '/template-gallery', '/changelog', '/reset-password', '/verify-email', '/invite', '/nope']) {
      await page.goto(path); await page.waitForTimeout(400);
      if (path === '/') await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); });
      await page.waitForTimeout(700);
      await check(page, path);
      if (path === '/') await page.screenshot({ path: `e2e/shots/landing-${label}.png`, fullPage: true });
      if (path === '/login') await shot(page, `login-${label}`);
    }
  });
  test(`app pages on ${label}`, async ({ browser }) => {
    const page = await newPage(browser, { viewport, reducedMotion: 'reduce', baseURL: 'http://localhost:3210' });
    await account(page);
    await page.goto('/dashboard');
    for (const n of ['Harbour lease renewal', 'Freelance agreement', 'Supplier terms', 'Volunteer consent form']) { await uploadPdf(page, await pdf(), `${n}.pdf`); await page.goto('/dashboard'); }
    await expect(page.locator('main canvas')).toHaveCount(4);
    await page.waitForTimeout(500);
    await shot(page, `dashboard-${label}`); await check(page, 'dashboard');
    for (const path of ['/documents', '/envelopes', '/inbox', '/signatures', '/settings']) { await page.goto(path); await page.waitForTimeout(500); await check(page, path); }
    await page.goto('/documents'); await page.getByRole('link', { name: /Supplier terms/ }).first().click();
    await expect(page.locator('[data-page="1"] canvas')).toBeVisible();
    await page.getByRole('button', { name: 'Text', exact: true }).click();
    await page.waitForTimeout(500);
    await shot(page, `editor-${label}`); await check(page, 'editor');
    await page.getByRole('button', { name: 'Signature', exact: true }).click();
    await page.getByRole('tab', { name: 'Type' }).click();
    await page.waitForTimeout(500);
    await shot(page, `signature-${label}`); await check(page, 'signature dialog');
  });
}
test('hero camera moves, and stays still with reduced motion', async ({ browser }) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    const page = await newPage(browser, { viewport: { width: 1440, height: 1200 }, reducedMotion, baseURL: 'http://localhost:3210' });
    await page.goto('/');
    const seen = new Set<string>();
    for (let i = 0; i < 13; i++) {
      await page.waitForTimeout(reducedMotion === 'reduce' ? 200 : 1000);
      seen.add(await page.locator('[data-cam]').evaluate((e) => getComputedStyle(e).transform));
      if (reducedMotion !== 'reduce') await page.locator('[data-cam]').locator('xpath=../..').screenshot({ path: `e2e/shots/hero-${String(i).padStart(2, '0')}.png`, animations: 'allow' });
    }
    if (reducedMotion === 'reduce') expect(seen.size).toBeLessThanOrEqual(2); else expect(seen.size).toBeGreaterThan(8);
  }
});
test('keyboard only: search, open, add and move a field', async ({ page }) => {
  await account(page);
  await page.goto('/dashboard');
  await uploadPdf(page, await pdf(), 'Keyboard test.pdf');
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Recent' })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.keyboard.type('keyb');
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-page="1"] canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Date', exact: true }).focus();
  await page.keyboard.press('Enter');
  const f = page.locator('[data-field="DATE"]');
  await page.waitForTimeout(400); // entry animation
  const before = (await f.boundingBox())!;
  await page.keyboard.press('Shift+ArrowRight');
  expect((await f.boundingBox())!.x).toBeGreaterThan(before.x + 5);
});
