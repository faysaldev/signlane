import { expect, test } from '@playwright/test';
import { APP_NAME, APP_TAGLINE } from '../src/shared/brand';

test('links to accessible SignLane artwork, app icons and absolute social previews', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/^SignLane /);
  const logo = page.getByRole('banner').getByRole('img', { name: APP_NAME });
  await expect(logo).toBeVisible();
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', APP_NAME);
  for (const [selector, width, height] of [['property="og:image"', 1200, 630], ['name="twitter:image"', 1200, 600]] as const) {
    const url = new URL((await page.locator(`meta[${selector}]`).getAttribute('content'))!);
    expect(url.origin).toBe(new URL(page.url()).origin);
    const res = await page.request.get(url.href);
    expect(res.headers()['content-type']).toContain('image/png');
    const png = await res.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width, height]);
  }
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ name: APP_NAME, short_name: APP_NAME, description: APP_TAGLINE });
  for (const path of ['/favicon.ico', '/icon.svg', '/apple-icon.png', ...manifest.icons.map((icon: { src: string }) => icon.src)]) {
    const res = await page.request.get(path);
    expect(res.ok(), path).toBe(true);
    expect(res.headers()['content-type']).toMatch(/^image\//);
  }
});
