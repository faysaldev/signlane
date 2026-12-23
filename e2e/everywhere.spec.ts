import AxeBuilder from '@axe-core/playwright';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { type Browser, type BrowserContextOptions, chromium, devices, expect, type Page, test } from '@playwright/test';
import { account, addPeople, drawSignature, pdf, placeFor, sent, settled, signPath, someone, uploadPdf } from './helpers';

const BASE = { baseURL: process.env.E2E_URL ?? 'http://localhost:3210' }, H = { Origin: BASE.baseURL };
const DESKTOP: BrowserContextOptions = { ...BASE, viewport: { width: 1440, height: 900 } }, PHONE: BrowserContextOptions = { ...BASE, ...devices['Pixel 7'], viewport: { width: 390, height: 844 } }, PANEL: BrowserContextOptions = { ...BASE, viewport: { width: 350, height: 720 } };
const open = async (b: Browser, o: BrowserContextOptions = DESKTOP) => (await b.newContext(o)).newPage();
const shot = async (page: Page, name: string) => { await page.waitForTimeout(500); await page.screenshot({ path: `e2e/shots/p6-${name}.png` }); };
async function check(page: Page, name: string) {
  await page.waitForTimeout(400); await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect.soft(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target + ' ' + n.any.map((a) => a.message)).slice(0, 3)}`)).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}
const post = async <T,>(p: Page, method: string, path: string, data: object = {}): Promise<T> => { const r = await p.request.fetch(`/api${path}`, { method, data, headers: H }); expect(r.ok(), `${method} ${path} ${r.status()}`).toBe(true); return (r.status() === 204 ? null : await r.json()) as T; };
/** Sends one document to one person and leaves the sender on its page. */
async function sendTo(page: Page, to: string, name: string, fields: string[], more?: () => Promise<void>) {
  await page.goto('/dashboard'); await uploadPdf(page, await pdf(), 'Harbour lease.pdf'); await page.getByRole('button', { name: 'Send to others' }).click(); await expect(page).toHaveURL(/\/envelopes\//);
  await addPeople(page, [{ name, email: to }]); await more?.(); await expect(page.getByText('All changes saved')).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click(); await expect(page.locator('[data-page="1"] canvas')).toBeVisible(); await placeFor(page, name, fields); if (fields.includes('Text')) await page.getByLabel('Label').fill('Job title');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
}
const start = async (p: Page) => { await p.getByLabel('I agree to sign electronically').check(); await p.getByRole('button', { name: 'Continue' }).click(); await p.getByRole('button', { name: 'Start' }).click(); };

test('log in with a face or fingerprint', async ({ browser }) => {
  const page = await open(browser), cdp = await page.context().newCDPSession(page); await account(page);
  await cdp.send('WebAuthn.enable'); await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.goto('/settings/apps'); await expect(page.getByText('No device added yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add this device' }).click(); await page.getByLabel('Password').fill('wrong password'); await page.getByRole('button', { name: 'Continue' }).click(); await expect(page.getByRole('dialog').getByRole('alert').first()).toBeVisible();
  await page.getByLabel('Password').fill('correct horse battery'); await page.getByRole('button', { name: 'Continue' }).click(); await expect(page.getByText('Added. You can log in with it from now on.')).toBeVisible();
  await shot(page, 'devices'); await check(page, 'devices and apps');
  await page.evaluate(() => document.documentElement.classList.add('dark')); await shot(page, 'devices-dark'); await check(page, 'devices, dark'); await page.evaluate(() => document.documentElement.classList.remove('dark'));
  await page.setViewportSize({ width: 390, height: 844 }); await shot(page, 'devices-phone'); await check(page, 'devices on a phone'); await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Account menu' }).click(); await page.getByRole('menuitem', { name: 'Log out' }).click(); await expect(page).toHaveURL(/\/login/); await shot(page, 'login'); await check(page, 'login');
  await page.getByRole('button', { name: 'Use Face ID or fingerprint' }).click(); await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/settings/apps'); await page.getByRole('button', { name: /^Remove / }).click(); await page.getByRole('button', { name: 'Remove', exact: true }).click(); await expect(page.getByText('No device added yet.')).toBeVisible();
});

test('alerts turn on, show and open the right page', async () => {
  // Only the full browser can show alerts, the small one for tests cannot.
  const browser = await chromium.launch({ channel: 'chromium' }), page = await open(browser); await account(page); await page.context().grantPermissions(['notifications'], { origin: BASE.baseURL });
  // The test browser has no push service of its own, so the address it would hand out is a stand-in.
  await page.addInitScript(() => {
    let on: object | null = null; const b = (n: number) => btoa(String.fromCharCode(...new Uint8Array(n).fill(4))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    PushManager.prototype.subscribe = async () => { on = { toJSON: () => ({ endpoint: `http://127.0.0.1:12120/push/${crypto.randomUUID()}`, keys: { p256dh: b(65), auth: b(16) } }), unsubscribe: async () => { on = null; return true; } }; return on as PushSubscription; };
    PushManager.prototype.getSubscription = async () => on as PushSubscription | null;
  });
  await page.goto('/settings/apps'); await page.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await page.reload();
  await page.getByRole('button', { name: 'Turn on here' }).click(); await expect(page.getByRole('button', { name: 'Turn off here' })).toBeVisible(); await shot(page, 'alerts');
  // A real push message for the service worker.
  const cdp = await page.context().newCDPSession(page); let id = ''; cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { id = e.registrations[0]?.registrationId ?? id; }); await cdp.send('ServiceWorker.enable'); await expect.poll(() => id).not.toBe('');
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: BASE.baseURL, registrationId: id, data: JSON.stringify({ title: 'SignLane', text: 'Omar asks you to sign Lease', path: '/inbox' }) });
  await expect.poll(() => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title, n.body, (n.data as { path: string }).path]))).toEqual([['SignLane', 'Omar asks you to sign Lease', '/inbox']]);
  await page.getByRole('button', { name: 'Turn off here' }).click(); await expect(page.getByRole('button', { name: 'Turn on here' })).toBeVisible(); await browser.close();
});

test('signing goes on without a connection', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser), to = someone(); await account(page); await sendTo(page, to, 'Priya Nair', ['Signature', 'Text']); await page.getByRole('button', { name: 'Send now' }).click(); await sent(page);
  const phone = await open(browser, PHONE), net = phone.context(); await phone.goto(await signPath(to)); await start(phone); await phone.evaluate(() => navigator.serviceWorker.ready.then(() => 1));
  await net.setOffline(true);
  await phone.getByRole('button', { name: 'Sign', exact: true }).click(); await drawSignature(phone); await phone.getByRole('textbox', { name: 'Job title' }).fill('Harbour master'); await phone.getByRole('button', { name: /^(Done|Next)$/ }).click();
  await phone.getByRole('button', { name: 'Finish and sign' }).click(); await expect(phone.getByRole('heading', { name: 'Signed on this device' })).toBeVisible(); await shot(phone, 'offline-signed'); await check(phone, 'signed offline');
  // Nothing but answers and the drawn signature is kept.
  const kept = await phone.evaluate(() => new Promise<Record<string, unknown>[]>((ok) => { const r = indexedDB.open('signlane', 1); r.onsuccess = () => { const q = r.result.transaction('waiting').objectStore('waiting').getAll(); q.onsuccess = () => ok(q.result as Record<string, unknown>[]); }; })); expect(kept).toHaveLength(1); expect(Object.keys(kept[0]!).sort()).toEqual(['body', 'id', 'sender', 'title']);
  await phone.reload(); await expect(phone.getByRole('heading', { name: 'You are offline' })).toBeVisible(); await expect(phone.getByText('Waiting to be sent')).toBeVisible(); await shot(phone, 'offline-page'); await check(phone, 'offline page');
  await expect(page.getByText('Waiting for Priya Nair')).toBeVisible();
  await net.setOffline(false); await expect(phone.getByText('Waiting to be sent')).toHaveCount(0, { timeout: 15_000 }); await phone.getByRole('button', { name: 'Try again' }).click(); await expect(phone.getByRole('heading', { name: /Signed|Everyone is done/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Download signed PDF' })).toBeVisible({ timeout: 25_000 }); await page.reload(); await expect(page.getByText(/device's clock/)).toBeVisible();
});

test('a request cancelled while someone was offline says so', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser), to = someone(); await account(page); await sendTo(page, to, 'Priya Nair', ['Signature']); await page.getByRole('button', { name: 'Send now' }).click(); await sent(page); const id = page.url().split('/').at(-1)!;
  const phone = await open(browser, PHONE); await phone.goto(await signPath(to)); await start(phone); await phone.context().setOffline(true);
  await phone.getByRole('button', { name: 'Sign', exact: true }).click(); await drawSignature(phone); await phone.getByRole('button', { name: 'Finish and sign' }).click(); await expect(phone.getByRole('heading', { name: 'Signed on this device' })).toBeVisible();
  await post(page, 'POST', `/envelopes/${id}/void`, { reason: 'Wrong price' }); await phone.context().setOffline(false);
  await expect(phone.getByRole('heading', { name: 'We could not send your answers' })).toBeVisible({ timeout: 15_000 }); await expect(phone.getByText('Nothing was signed.')).toBeVisible(); await shot(phone, 'offline-cancelled'); await check(phone, 'cancelled while offline');
  await phone.getByRole('button', { name: 'Open the request' }).click(); await expect(phone.getByRole('heading', { name: /This request is closed|This request was cancelled|Open this from your email/ })).toBeVisible();
});

test('a signature drawn offline is saved when the connection is back', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser), to = someone(); await account(page); await sendTo(page, to, 'Priya Nair', ['Signature', 'Text']); await page.getByRole('button', { name: 'Send now' }).click(); await sent(page);
  const phone = await open(browser, PHONE); await phone.goto(await signPath(to)); await start(phone); await phone.context().setOffline(true); await phone.getByRole('button', { name: 'Sign', exact: true }).click(); await drawSignature(phone); await phone.context().setOffline(false);
  await expect(phone.getByText('Saved. You can finish later')).toBeVisible({ timeout: 15_000 }); await phone.getByRole('textbox', { name: 'Job title' }).fill('Harbour master'); await phone.getByRole('button', { name: /^(Done|Next)$/ }).click(); await phone.getByRole('button', { name: 'Finish and sign' }).click(); await expect(phone.getByRole('heading', { name: /Signed. Thank you|Everyone is done/ })).toBeVisible();
});

test('a photo ID before signing, and a notary after', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await open(browser), to = someone(); await account(page);
  await sendTo(page, to, 'Priya Nair', ['Signature'], async () => { await page.getByRole('button', { name: /More options/ }).first().click(); await page.getByText('Ask for a photo ID and a photo of their face').click(); await shot(page, 'id-setting'); await check(page, 'ID setting'); });
  await expect(page.getByText('ID check')).toBeVisible(); await page.getByRole('button', { name: 'Send now' }).click(); await sent(page);
  const phone = await open(browser, PHONE); await phone.goto(await signPath(to)); await expect(phone.getByRole('heading', { name: 'Show your ID' })).toBeVisible(); await expect(phone.getByText('Harbour lease')).toHaveCount(0); await shot(phone, 'id-start'); await check(phone, 'ID start');
  const show = async (name: string) => { await phone.getByRole('button', { name: /Start/ }).click(); await phone.getByLabel('Name on the ID').fill(name); await phone.getByRole('button', { name: 'Done' }).click(); };
  await show('Someone Else'); await expect(phone.getByText('The name on the ID is not the name in this request')).toBeVisible({ timeout: 15_000 }); await expect(phone.getByText('Tries left today: 4')).toBeVisible(); await shot(phone, 'id-failed'); await check(phone, 'ID failed');
  await show('Priya Nair'); await expect(phone.getByLabel('I agree to sign electronically')).toBeVisible({ timeout: 15_000 }); await start(phone); await phone.getByRole('button', { name: 'Sign', exact: true }).click(); await drawSignature(phone); await phone.getByRole('button', { name: 'Finish and sign' }).click();
  await expect(page.getByRole('button', { name: 'Ask a notary' })).toBeVisible({ timeout: 25_000 }); await page.getByRole('button', { name: 'Ask a notary' }).click(); await shot(page, 'notary-ask'); await check(page, 'ask a notary');
  await page.getByRole('button', { name: 'Send to Proof' }).click(); await expect(page.getByText('Meeting not held yet')).toBeVisible(); await settled(page); await page.getByRole('heading', { name: 'Notary' }).scrollIntoViewIfNeeded(); await shot(page, 'notary'); await check(page, 'notary');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click(); await page.getByRole('button', { name: 'Cancel the meeting' }).click(); await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible();
});

/** Stands in for Microsoft's script, with a mail or a document behind it. */
const OFFICE = `const ok=(v)=>({status:'succeeded',value:v}); window.__opened=[]; window.__done=[]; const F=window.__file;
window.Office={onReady:async()=>({host:'x'}),context:{ui:{openBrowserWindow:(u)=>window.__opened.push(u)},mailbox:{addHandlerAsync(){},item:{attachments:F?[{id:'a',name:'Harbour lease.pdf',size:20480,isInline:false,attachmentType:'file'},{id:'b',name:'logo.png',size:9,isInline:true,attachmentType:'file'},{id:'c',name:'song.mp3',size:9,isInline:false,attachmentType:'file'}]:[],getAttachmentContentAsync:(id,cb)=>cb(ok({content:F,format:'base64'})),displayReplyForm:(o)=>window.__done.push(o)}},
document:{url:'C:\\\\Contracts\\\\Supply.docx',getFileAsync:(t,o,cb)=>{const b=Uint8Array.from(atob(F),(c)=>c.charCodeAt(0));const n=Math.ceil(b.length/5000);cb(ok({size:b.length,sliceCount:n,getSliceAsync:(i,c)=>c(ok({data:[...b.slice(i*5000,(i+1)*5000)]})),closeAsync:(c)=>{window.__done.push('closed');c()}}))}}}};
window.Word={run:async(fn)=>{const range=(t)=>({text:t,select(){window.__done.push(['select',t])},insertText(x){window.__done.push(['replace',t,x]);return range(x)},expandTo(){return this}});const doc={changeTrackingMode:'Off',body:{search:(t)=>({items:[range(t)],load(){}}),insertParagraph:(x)=>{window.__done.push(['add',x]);return range(x)}}};const r=await fn({document:doc,sync:async()=>{}});window.__done.push(doc.changeTrackingMode);return r}};`;
async function panel(browser: Browser, page: Page, app: 'outlook' | 'word', file: Buffer) {
  await page.goto('/settings/apps'); const name = app === 'word' ? 'Microsoft Word' : 'Outlook'; await page.getByRole('button', { name: new RegExp(`Get a code for .*${app}`, 'i') }).click(); await expect(page.getByLabel('Code', { exact: true })).toBeVisible(); await shot(page, `code-${app}`); await check(page, `code for ${name}`);
  const code = (await page.getByLabel('Code', { exact: true }).textContent())!, p = await open(browser, PANEL);
  await p.route('https://appsforoffice.microsoft.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: OFFICE })); await p.addInitScript((f) => { (window as unknown as { __file: string }).__file = f; }, file.toString('base64'));
  await p.goto(`/addin/${app}`); await expect(p.getByRole('heading', { name: 'Connect your account' })).toBeVisible(); await shot(p, `${app}-connect`); await check(p, `${app} connect`);
  await p.getByLabel('Code').fill('AAAA2222'); await p.getByRole('button', { name: 'Connect' }).click(); await expect(p.getByRole('alert').first()).toBeVisible(); await p.getByLabel('Code').fill(code.toLowerCase()); await p.getByRole('button', { name: 'Connect' }).click();
  return p;
}
const seen = <T,>(p: Page, what: '__opened' | '__done') => p.evaluate((k) => (window as unknown as Record<string, unknown>)[k], what) as Promise<T>;

test('Outlook: sign or send an attachment, and reply with the signed copy', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await open(browser); await account(page); const p = await panel(browser, page, 'outlook', await pdf());
  await expect(p.getByText('Harbour lease.pdf')).toBeVisible(); await expect(p.getByText('song.mp3')).toHaveCount(0); await expect(p.getByText('logo.png')).toHaveCount(0); await shot(p, 'outlook'); await check(p, 'Outlook');
  await p.getByRole('button', { name: 'Send Harbour lease.pdf for signature' }).click(); await expect(p.getByText(/^Ready\. Choose who signs/)).toBeVisible(); let [url] = await seen<string[]>(p, '__opened'); await page.goto(url!); await expect(page.getByLabel('Name of person 1')).toBeVisible();
  await p.getByRole('button', { name: 'Sign Harbour lease.pdf myself' }).click(); await expect(p.getByText(/^Ready\. Sign it/)).toBeVisible(); url = (await seen<string[]>(p, '__opened'))[1]; expect(url).toMatch(/\/documents\/[0-9a-f-]{36}$/); await page.goto(url!); await expect(page.locator('[data-page="1"] canvas')).toBeVisible();
  // The panel can reach nothing else, and stops at once when it is disconnected here.
  const token = await p.evaluate(() => localStorage.getItem('addin:OUTLOOK')); for (const path of ['/contacts', '/team', '/envelopes']) expect((await p.request.get(`/api${path}`, { headers: { 'X-Embed-Session': token! } })).status(), path).toBe(403);
  await page.goto('/settings/apps'); await expect(page.getByRole('heading', { name: 'Connected now' })).toBeVisible(); await shot(page, 'apps-connected'); await page.getByRole('button', { name: /^Remove Outlook/ }).click(); await page.getByRole('button', { name: 'Disconnect', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Connected now' })).toHaveCount(0);
  await p.reload(); await expect(p.getByRole('heading', { name: 'Connect your account' })).toBeVisible();
});

test('Word: compare with our rules, suggest wording, negotiate and send', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await open(browser); await account(page); await post(page, 'PATCH', '/admin/settings', { aiEnabled: true }); await post(page, 'POST', '/review-rules', { title: 'Notice', rule: 'We can leave with 30 days of notice.', wording: 'Either side can end this with 30 days of notice.' });
  const p = await panel(browser, page, 'word', readFileSync('e2e/fixtures/sample.docx')); await expect(p.getByRole('button', { name: 'Compare with our rules' })).toBeEnabled(); await shot(p, 'word'); await check(p, 'Word');
  // The answer belongs to the exact PDF our server made of this file.
  await p.route('**/api/ai/documents', async (r) => {
    const { documentId } = r.request().postDataJSON() as { documentId: string }, { url } = await post<{ url: string }>(page, 'GET', `/documents/${documentId}/file?kind=original`), hash = createHash('sha256').update(Buffer.from(await (await fetch(url)).arrayBuffer())).digest('hex');
    await fetch('http://127.0.0.1:12120/__set', { method: 'POST', body: JSON.stringify({ key: `ai:${hash}`, value: { data: { items: [{ rule: 1, status: 'missing', why: 'The contract does not say how to end it.', wording: 'Either side can end this with 30 days of notice.', quote: '', page: 1 }] } } }) }); await r.continue();
  });
  await p.getByRole('button', { name: 'Compare with our rules' }).click(); await expect(p.getByText('The contract does not say how to end it.')).toBeVisible({ timeout: 25_000 }); await shot(p, 'word-review'); await check(p, 'Word review');
  await p.getByRole('button', { name: 'Suggest this wording for Notice' }).click(); await expect(p.getByText('Added as a tracked change.', { exact: false })).toBeVisible(); const done = await seen<unknown[]>(p, '__done'); expect(done).toContain('closed'); expect(done).toContain('TrackAll'); expect(done).toContainEqual(['add', 'Either side can end this with 30 days of notice.']);
  await p.getByRole('button', { name: 'Negotiate it' }).click(); await expect(p.getByText(/^The negotiation is ready/)).toBeVisible({ timeout: 15_000 }); const [url] = await seen<string[]>(p, '__opened'); await page.goto(url!); await expect(page.getByText('Only your team can see this')).toBeVisible();
  await p.getByRole('button', { name: 'Send for signature' }).click(); await expect(p.getByText(/^Ready\. Choose who signs/)).toBeVisible({ timeout: 15_000 });
});

test('add-in files and phone links are served, and only Office may frame the panels', async ({ request }) => {
  for (const app of ['outlook', 'word']) {
    const r = await request.get(`${BASE.baseURL}/addin/${app}/manifest.xml`), xml = await r.text(); expect(r.headers()['content-type']).toContain('application/xml'); expect(xml).toContain(`${BASE.baseURL}/addin/${app}"`);
    for (const [, id] of xml.matchAll(/resid="([^"]+)"/g)) expect(xml).toContain(`id="${id}"`);
    for (const [, icon] of xml.matchAll(/DefaultValue="([^"]+\.png)"/g)) expect((await request.get(icon!)).status(), icon).toBe(200);
    const csp = (await request.get(`${BASE.baseURL}/addin/${app}`)).headers()['content-security-policy']!; expect(csp).toContain('https://appsforoffice.microsoft.com'); expect(csp).toContain('frame-ancestors https://*.office.com'); expect(csp).not.toContain("frame-ancestors 'none'");
  }
  expect((await request.get(`${BASE.baseURL}/settings`)).headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect((await request.get(`${BASE.baseURL}/.well-known/assetlinks.json`)).headers()['content-type']).toContain('json'); expect((await request.get(`${BASE.baseURL}/.well-known/apple-app-site-association`)).status()).toBe(200);
});
