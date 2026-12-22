import type { NextConfig } from 'next';

const storage = new URL(process.env.S3_PUBLIC_ENDPOINT ?? 'http://localhost:9200').origin;
const dev = process.env.NODE_ENV === 'development';
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' blob: data: ${storage}`,
  "font-src 'self' data:",
  `connect-src 'self' blob: ${storage}${dev ? ' ws:' : ''}`,
  "worker-src 'self' blob:",
  // Videos in proposals are loaded only after a click, and only from these two sites.
  "frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  // Written into the build, because src/proxy.ts needs both.
  env: { CONTENT_POLICY: csp, API_ORIGIN: process.env.API_URL ?? 'http://localhost:4200' },
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  outputFileTracingRoot: new URL('.', import.meta.url).pathname,
  poweredByHeader: false,
  devIndicators: false,
  // Uploads pass through this server. The default would cut them off at 10 MB.
  experimental: { proxyClientMaxBodySize: '55mb' },
  // The browser only talks to this site, so login cookies stay first party.
  rewrites: async () => [{ source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://localhost:4200'}/api/:path*` }],
  headers: async () => [
    // Pages for frames get their own policy from src/proxy.ts.
    { source: '/((?!embed/).*)', headers: [{ key: 'Content-Security-Policy', value: csp }] },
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
