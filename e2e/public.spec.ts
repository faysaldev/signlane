import { expect, test } from '@playwright/test';
import { account } from './helpers';

const TOKEN = 'A'.repeat(43);
test('emailed links that are cut off or old explain what to do', async ({ page }) => {
  for (const [path, title, go] of [['/reset-password', 'This link is not complete', 'Get a new link'], ['/verify-email', 'This link is not complete', 'Go to log in'], ['/invite', 'This invitation cannot be used', 'Go to the start page']] as const) {
    await page.goto(path); await expect(page.getByRole('heading', { name: title })).toBeVisible(); await expect(page.getByRole('link', { name: go })).toBeVisible();
  }
  await page.goto('/login'); await page.goto(`/reset-password#token=${TOKEN}`);
  await page.getByLabel('New password').fill('a long new password'); await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'expired' })).toBeVisible(); await expect(page.getByRole('link', { name: 'Get a new link' })).toBeVisible();
  await expect(page).toHaveTitle('Choose a new password | SignLane');
});
test('every page has its own title', async ({ page }) => {
  for (const [path, title] of [['/', 'SignLane | E-signatures and proposals'], ['/faq', 'Questions and answers | SignLane'], ['/login', 'Log in | SignLane'], ['/nope', 'Page not found | SignLane']] as const) { await page.goto(path); await expect(page).toHaveTitle(title); }
  await account(page); await page.goto('/envelopes'); await expect(page).toHaveTitle('Agreements | SignLane');
});
test('plans show when the backend does not answer', async ({ page }) => {
  await page.route('**/api/plans', (r) => r.abort());
  await page.goto('/pricing'); await expect(page.getByRole('heading', { name: 'Business', exact: true })).toBeVisible(); await expect(page.getByRole('link', { name: 'Start free trial' })).toHaveCount(3);
});
test('a visitor finds help and writes to us', async ({ page }) => {
  await page.goto('/'); await page.getByRole('contentinfo').getByRole('link', { name: 'Help', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'How can we help?' })).toBeVisible(); await page.getByRole('link', { name: 'Write to us' }).click();
  await page.getByRole('button', { name: 'Send message' }).click(); await expect(page.getByText('Enter your name')).toBeVisible(); await expect(page.getByText('Write at least 10 characters')).toBeVisible();
  await page.getByLabel('Name').fill('Nora Lind'); await page.getByLabel('Email').fill('nora@example.test'); await page.getByLabel('What is it about?').selectOption('BILLING'); await page.getByLabel('Message').fill('How do I change my plan?');
  await page.getByRole('button', { name: 'Send message' }).click(); await expect(page.getByRole('heading', { name: 'Message sent' })).toBeVisible();
});
test('a password can be shown', async ({ page }) => {
  await page.goto('/login'); const box = page.getByLabel('Password'); await box.fill('something'); await expect(box).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: /^Show/ }).click(); await expect(box).toHaveAttribute('type', 'text');
});
test('public pages for visitors and search engines', async ({ page, request }) => {
  expect(await (await request.get('/sitemap.xml')).text()).toContain('/faq</loc>'); expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap:');
  await page.goto('/'); const links = await page.locator('a[href^="/"]').evaluateAll((a) => [...new Set(a.map((x) => x.getAttribute('href')!.split('#')[0] || '/'))]);
  for (const l of links) expect((await request.get(l)).status(), l).toBe(200);
});
test('the example proposal adds up, and use cases open from the landing page', async ({ page }) => {
  await page.goto('/'); const total = page.locator('#proposals output'); await expect(total).toHaveText('$6,175.00');
  await page.getByLabel('Second language').check(); await expect(total).toHaveText('$7,065.00'); await page.getByLabel('Photo day').uncheck(); await expect(total).toHaveText('$6,420.00');
  await page.getByRole('link', { name: 'See how it works for hiring' }).click(); await expect(page).toHaveURL(/use-cases#hiring/); await expect(page.getByRole('heading', { name: 'Hiring' })).toBeInViewport();
});
test('the menu folds, and says where you are', async ({ page }) => {
  await account(page); await page.goto('/dashboard'); const nav = page.getByRole('navigation', { name: 'Main' }), sales = nav.getByRole('button', { name: 'Sales', exact: true });
  await expect(nav.getByRole('link', { name: 'My files' })).toBeVisible(); await expect(nav.getByRole('link', { name: 'Proposals' })).toHaveCount(0);
  await sales.click(); await expect(nav.getByRole('link', { name: 'Proposals' })).toBeVisible(); await page.reload(); await expect(nav.getByRole('link', { name: 'Proposals' })).toBeVisible();
  await sales.click(); await page.reload(); await expect(nav.getByRole('link', { name: 'My files' })).toBeVisible(); await expect(nav.getByRole('link', { name: 'Proposals' })).toHaveCount(0);
  await expect(page.getByText('Start signing')).toBeVisible();
  await page.goto('/brand'); await expect(nav.getByRole('link', { name: 'Brand' })).toHaveAttribute('aria-current', 'page'); await expect(page.getByRole('region', { name: 'Preview' })).toContainText("Maya Collins's workspace asks you to sign a document.");
  await page.getByRole('button', { name: 'Account menu' }).click(); await expect(page.getByRole('menu').getByText(/Owner, Business trial/)).toBeVisible(); await expect(page.getByRole('menu').getByText(/@example\.test/)).toBeVisible(); await page.keyboard.press('Escape');
  for (const [path, title] of [['/settings', 'Settings | SignLane'], ['/settings/apps', 'Devices and apps, settings | SignLane'], ['/settings/log', 'Team history, settings | SignLane']] as const) { await page.goto(path); await expect(page).toHaveTitle(title); }
});
