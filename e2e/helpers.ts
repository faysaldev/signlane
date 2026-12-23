import { expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { degrees, PDFDocument, rgb } from 'pdf-lib';
const ORIGIN = process.env.E2E_URL ?? 'http://localhost:3210';
/** Waits until everything that moves has stopped, however busy the computer is. Endless animations do not count. */
export async function settled(page: Page) {
  for (let still = 0; still < 3; ) { await page.waitForTimeout(100); still = await page.evaluate(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity)) ? still + 1 : 0; }
}
export const PASSWORD = 'correct horse battery';

export async function mailToken(to: string): Promise<string> {
  for (let i = 0; i < 100; i++) {
    const { messages } = await (await fetch(`http://localhost:8026/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json();
    if (messages[0]) return /#token=([\w-]+)/.exec((await (await fetch(`http://localhost:8026/api/v1/message/${messages[0].ID}`)).json()).Text)![1]!;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('No email arrived');
}
/** Makes a confirmed account through the API and logs the page in. */
export async function account(page: Page, name = 'Maya Collins') {
  const email = `e2e-${randomUUID()}@example.test`, headers = { Origin: ORIGIN };
  const post = async (path: string, data: object) => expect((await page.request.post(`/api${path}`, { data, headers })).ok()).toBe(true);
  await post('/auth/signup', { name, email, password: PASSWORD });
  await post('/auth/verify-email', { token: await mailToken(email) });
  await post('/auth/login', { email, password: PASSWORD });
  return email;
}
export async function pdf(pages: { w: number; h: number; rotation?: number }[] = [{ w: 595, h: 842 }], padding = 0): Promise<Buffer> {
  const d = await PDFDocument.create();
  pages.forEach((s, n) => {
    const p = d.addPage([s.w, s.h]); p.setRotation(degrees(s.rotation ?? 0));
    p.drawText(`Consulting agreement ${n + 1}`, { x: 50, y: s.h - 80, size: 20 });
    for (let i = 0; i < 9; i++) p.drawRectangle({ x: 50, y: s.h - 130 - i * 22, width: (s.w - 100) * (i % 3 === 2 ? 0.6 : 1), height: 5, color: rgb(0.85, 0.85, 0.83) });
  });
  if (padding) { const noise = new Uint8Array(padding); for (let i = 0; i < padding; i += 65536) crypto.getRandomValues(noise.subarray(i, i + 65536)); await d.attach(noise, 'x.bin'); }
  return Buffer.from(await d.save());
}
export async function uploadPdf(page: Page, buffer: Buffer, name = 'Consulting agreement.pdf') {
  await page.getByLabel('Choose a file').setInputFiles({ name, mimeType: 'application/pdf', buffer });
  await expect(page).toHaveURL(/\/documents\/[0-9a-f-]{36}/);
  await expect(page.locator('[data-page="1"] canvas')).toBeVisible();
}
export async function drawSignature(page: Page) {
  const box = (await page.getByLabel('Drawing area').boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 110); await page.mouse.down();
  for (let i = 1; i <= 40; i++) await page.mouse.move(box.x + 60 + i * 8, box.y + 90 + Math.sin(i / 2.2) * 40);
  await page.mouse.up();
  await page.getByRole('button', { name: /^Save (signature|initials)$/ }).click();
}
/** The newest signing link sent to an address, as a path on this site. */
export async function signPath(to: string, subject = /sent you/): Promise<string> {
  for (let i = 0; i < 150; i++) {
    const { messages } = (await (await fetch(`http://localhost:8026/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json()) as { messages: { ID: string; Subject: string }[] };
    const m = messages.find((x) => subject.test(x.Subject));
    if (m) return /\/sign\/[\w-]{36}#token=[\w-]+/.exec((await (await fetch(`http://localhost:8026/api/v1/message/${m.ID}`)).json()).Text)![0];
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No signing email for ${to}`);
}
export const someone = () => `e2e-${randomUUID()}@example.test`;
export async function addPeople(page: Page, people: { name: string; email: string; role?: string }[]) {
  for (const [i, p] of people.entries()) {
    if (i) await page.getByRole('button', { name: 'Add a person' }).click();
    await page.getByLabel(`Name of person ${i + 1}`).fill(p.name);
    await page.getByLabel(`Email of person ${i + 1}`).fill(p.email);
    if (p.role) await page.getByLabel(`Role of person ${i + 1}`).selectOption(p.role);
  }
}
/** Places fields for a person by clicking the palette. */
export async function placeFor(page: Page, name: string, types: string[]) {
  await page.getByRole('radio', { name, exact: true }).click();
  for (const t of types) await page.getByRole('button', { name: t, exact: true }).click();
}
/** The newest link of one kind sent to an address, such as a proposal ("p") or a deal room ("r"). */
export async function guestPath(to: string, kind: 'p' | 'r' | 'n', not = ''): Promise<string> {
  for (let i = 0; i < 150; i++) {
    const { messages } = (await (await fetch(`http://localhost:8026/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json()) as { messages: { ID: string }[] };
    for (const m of messages) { const hit = new RegExp(`/${kind}/[\\w-]{36}#token=[\\w-]+`).exec((await (await fetch(`http://localhost:8026/api/v1/message/${m.ID}`)).json()).Text)?.[0]; if (hit && hit !== not) return hit; }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No link for ${to}`);
}
/** An envelope can be taken back for a few seconds. This waits until it really went out. */
export async function sent(page: Page) {
  const bar = page.getByText('Sending your envelope');
  await expect(bar).toBeVisible(); await expect(bar).toBeHidden({ timeout: 25_000 });
}
