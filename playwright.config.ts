import { defineConfig, devices } from '@playwright/test';
import { writeFileSync } from 'node:fs';
// These tests drive the whole product, so they need the server project too. It is expected next to this folder.
const SERVER = process.env.SERVER_DIR ?? '../esign-server';
process.loadEnvFile(`${SERVER}/.env`);
// A production build on its own ports, using the test database, Redis index and bucket.
const APP_URL = 'http://localhost:3210', API_URL = 'http://localhost:4210';
const env = {
  ...(process.env as Record<string, string>), NODE_ENV: 'production', APP_URL, API_URL, PORT: '4210', S3_PUBLIC_ENDPOINT: 'http://localhost:9200', TRUST_PROXY_HOPS: '1',
  DATABASE_URL: process.env.DATABASE_URL!.replace(/\/[^/?]+(\?|$)/, '/esign_test$1'),
  REDIS_URL: process.env.REDIS_URL!.replace(/(:\d+)(\/\d*)?$/, '$1/2'),
  S3_BUCKET: 'esign-test', S3_CREATE_BUCKET: 'true', RATE_LIMIT_MULTIPLIER: '1000', CONVERTER_URL: 'http://localhost:3300', NEXT_DIST_DIR: '.next-e2e',
  // Payments go to a stand-in for Stripe (e2e/stripe.mjs). Nothing in these tests can reach the real one.
  STRIPE_SECRET_KEY: 'sk_test_stand_in', STRIPE_WEBHOOK_SECRET: 'whsec_stand_in', STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_connect', STRIPE_API_URL: 'http://127.0.0.1:12114', STRIPE_PRICE_PERSONAL: '', STRIPE_PRICE_STANDARD: '', STRIPE_PRICE_BUSINESS: '',
};
// The API runs as a test, because only then may it talk to stand-ins (e2e/services.mjs) instead of the real services.
const names = ['GOOGLE', 'DROPBOX', 'MICROSOFT', 'SLACK', 'HUBSPOT', 'SALESFORCE', 'QUICKBOOKS', 'XERO'].flatMap((p) => [`${p}_CLIENT_ID`, `${p}_CLIENT_SECRET`]);
const apiEnv = {
  ...env, NODE_ENV: 'test', LOG_LEVEL: 'info', STAND_IN_URL: 'http://127.0.0.1:12120', ALLOW_PRIVATE_HOSTS: '127.0.0.1:12120,127.0.0.1:12121', DNS_FILE: '/tmp/esign-e2e-dns.json', ANTHROPIC_API_KEY: 'stand-in',
  STRIPE_IDENTITY: 'true', PROOF_API_KEY: 'stand-in', GMAIL_ADDON_CLIENT_ID: 'gmail-client', GMAIL_ADDON_SERVICE_ACCOUNT: 'addon@gcp.test', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'stand-in', TWILIO_FROM: '+15005550006', TWILIO_WHATSAPP_FROM: '+15005550007', ...Object.fromEntries(names.map((n) => [n, 'stand-in'])),
};
// Domain records the tests answer with, in place of the real DNS. Tests add to it.
if (!process.env.PW_REUSE && !process.env.TEST_WORKER_INDEX) writeFileSync(apiEnv.DNS_FILE, '{}');
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 4, timeout: 60_000, reporter: 'list',
  use: { baseURL: process.env.E2E_URL ?? APP_URL, trace: 'retain-on-failure', actionTimeout: 10_000, launchOptions: { args: ['--font-render-hinting=none'] } },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  // PW_REUSE=1 uses test servers that are already running.
  webServer: process.env.PW_REUSE ? undefined : [
    { command: 'node e2e/stripe.mjs', url: 'http://localhost:12114/up', timeout: 10_000 },
    { command: 'node e2e/services.mjs', env: { APP_URL }, wait: { stdout: /Services running/ }, stdout: 'pipe', timeout: 10_000 },
    { command: 'pnpm exec prisma generate && pnpm exec prisma migrate deploy && pnpm build && node dist/server.js', cwd: SERVER, url: `${API_URL}/api/health`, env: apiEnv, timeout: 90_000 },
    { command: 'until curl -sf http://localhost:4210/api/health >/dev/null; do sleep 0.3; done; exec node dist/worker.js', cwd: SERVER, env: apiEnv, wait: { stdout: /Worker running/ }, stdout: 'pipe', timeout: 90_000 },
    // The website gets one setting, like everywhere else.
    { command: 'pnpm build && pnpm exec next start -p 3210', url: APP_URL, env: { NODE_ENV: 'production', NEXT_DIST_DIR: '.next-e2e', API_URL }, timeout: 120_000 },
  ],
});
