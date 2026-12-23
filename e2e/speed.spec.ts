import { devices, expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { account, pdf, signPath, someone } from './helpers';
const O = 'http://localhost:3210', H = { Origin: O };
test('speed', async ({ browser }) => {
  test.setTimeout(100_000);
  const page = await (await browser.newContext({ baseURL: O })).newPage(); await account(page); const a = someone();
  const call = async (m: string, p: string, data: object) => { const r = await page.request.fetch(`/api${p}`, { method: m, headers: H, data }); expect(r.ok(), await r.text()).toBe(true); return r.json().catch(() => null); };
  const d = await (await page.request.post('/api/documents', { headers: H, multipart: { file: { name: 'Lease.pdf', mimeType: 'application/pdf', buffer: await pdf() } } })).json();
  const e = await call('POST', '/envelopes', { documentId: d.id }), s = await call('PUT', `/envelopes/${e.id}`, { revision: e.revision, title: 'Lease', message: '', expiryDays: 30, reminderDays: null, recipients: [{ id: null, name: 'Ana Ruiz', email: a, role: 'SIGNER', step: 1 }] });
  await call('PUT', `/envelopes/${e.id}/documents/${s.documents[0].id}/fields`, { revision: s.documents[0].revision, fields: [{ id: randomUUID(), type: 'SIGNATURE', page: 1, xPct: 10, yPct: 50, wPct: 30, hPct: 5, fontSize: 12, required: true, value: null, signatureId: null, recipientId: s.recipients[0].id, options: {}, locked: false, label: '' }] });
  const n = await (await page.request.get(`/api/envelopes/${e.id}`)).json(); await call('POST', `/envelopes/${e.id}/send`, { revision: n.revision, sendAt: null });
  const link = await signPath(a);
  for (let i = 0; i < 3; i++) {
    const p = await (await browser.newContext({ ...devices['Pixel 7'], baseURL: O })).newPage(), c = await p.context().newCDPSession(p);
    await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 }); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await p.addInitScript(() => { const w = window as any; w.v = { lcp: 0, cls: 0 }; new PerformanceObserver((l) => { for (const x of l.getEntries()) { w.v.lcp = x.startTime; w.v.el = (x as any).element?.textContent?.slice(0, 40); } }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver((l) => { for (const x of l.getEntries() as any[]) if (!x.hadRecentInput) w.v.cls += x.value; }).observe({ type: 'layout-shift', buffered: true }); });
    await p.goto(link); await p.waitForTimeout(3500);
    if (!i) await p.screenshot({ path: '/tmp/claude-1000/s/844780529233/scratchpad/look/sign.png' });
    console.log('RES', JSON.stringify(await p.evaluate(() => ({ ...(window as any).v, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime }))));
    if (!i) console.log('NET', await p.evaluate(() => (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).map((r) => `${Math.round(r.startTime)}-${Math.round(r.responseEnd)} ${Math.round(r.transferSize / 1024)}k ${r.name.split('/').slice(-2).join('/').slice(-40)}`).join('\nNET ')));
    await p.context().close();
  }
});
