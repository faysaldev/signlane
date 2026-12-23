import type { NextConfig } from 'next';
import { contentPolicy } from './src/lib/policy';

const API = process.env.API_URL ?? 'http://localhost:4200';

const config: NextConfig = {
  // Written into the build. Everything else about this site comes from the backend while it runs (src/lib/site.ts).
  env: { API_ORIGIN: API },
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  outputFileTracingRoot: new URL('.', import.meta.url).pathname,
  poweredByHeader: false,
  devIndicators: false,
  // Uploads pass through this server. The default would cut them off at 10 MB.
  experimental: { proxyClientMaxBodySize: '55mb' },
  // The browser only talks to this site, so login cookies stay first party.
  rewrites: async () => [
    // Phones ask here which app belongs to this address, so a face or fingerprint works in the app too.
    ...([['assetlinks.json', 'assetlinks'], ['apple-app-site-association', 'apple']] as const).map(([file, name]) => ({ source: `/.well-known/${file}`, destination: `${API}/api/well-known/${name}` })),
    { source: '/api/:path*', destination: `${API}/api/:path*` },
  ],
  headers: async () => [
    // Pages get their policy from src/proxy.ts. This is for everything it skips: the same list as its matcher.
    { source: '/((?:api|_next|pdfjs|fonts|icons)/.*|.*\\.(?:svg|png|js|webmanifest|ico))', headers: [{ key: 'Content-Security-Policy', value: contentPolicy() }] },
    { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    {
    source: '/:path*',
    headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ],
  }],
};
export default config;
