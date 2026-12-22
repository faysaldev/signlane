// Stand-ins for everything outside the app: AI, texts, cloud drives and webhooks (12120), an identity provider (12121), and a customer's own site (12122).
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Both come from the server project, which is expected next to this one.
const SERVER = resolve(process.env.SERVER_DIR ?? '../esign-server'), { start } = await import(pathToFileURL(`${SERVER}/test/stand-in.ts`).href);

const APP = process.env.APP_URL ?? 'http://localhost:3210', { default: OidcProvider } = await import(createRequire(`${SERVER}/package.json`).resolve('oidc-provider'));
await start(12120);
// Logs in whoever the test names in a cookie-free way: the address is the last one set at /as/<email>.
let who = '';
const provider = new OidcProvider('http://127.0.0.1:12121', {
  clients: [{ client_id: 'app', client_secret: 'stand-in-client-secret', redirect_uris: [`${APP}/api/auth/sso/callback`], token_endpoint_auth_method: 'client_secret_post' }],
  claims: { openid: ['sub'], email: ['email', 'email_verified'], profile: ['name'] }, conformIdTokenClaims: false, features: { devInteractions: { enabled: false } }, cookies: { keys: ['stand-in'] }, pkce: { required: () => true },
  findAccount: (_c, id) => ({ accountId: id, claims: () => ({ sub: id, email: id, email_verified: true, name: 'Sam Okafor' }) }), interactions: { url: (_c, i) => `/go/${i.uid}` },
  loadExistingGrant: async (ctx) => { const g = new ctx.oidc.provider.Grant({ clientId: ctx.oidc.client.clientId, accountId: ctx.oidc.session.accountId }); g.addOIDCScope('openid email profile'); await g.save(); return g; },
}), run = provider.callback();
createServer((req, res) => {
  if (req.url.startsWith('/as/')) { who = decodeURIComponent(req.url.slice(4)); return res.end('ok'); }
  if (req.url.startsWith('/go/')) return void provider.interactionFinished(req, res, { login: { accountId: who, remember: false } });
  void run(req, res);
}).listen(12121, '127.0.0.1');
// Shows an address in a frame and lists the messages it sends.
createServer((req, res) => {
  const src = new URL(req.url, 'http://localhost').searchParams.get('src') ?? '';
  res.setHeader('content-type', 'text/html');
  res.end(`<!doctype html><title>Customer site</title><body style="margin:0"><iframe title="Signing" src="${src.replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`)}" style="width:100%;height:92vh;border:0"></iframe><p id="log"></p><script>addEventListener('message', (e) => { document.getElementById('log').textContent += e.origin + ' ' + e.data.type + ';' })</script>`);
}).listen(12122, '127.0.0.1', () => console.log('Services running'));
