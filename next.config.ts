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
  // Videos, booking pages and slides in proposals are loaded only after a click, and only from these sites (embedOf in src/shared).
  'frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://calendly.com https://cal.com https://calendar.google.com https://meetings.hubspot.com https://www.loom.com https://docs.google.com https://embed.figma.com',
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

// The panels inside Outlook and Word. Microsoft asks for its own copy of the script, and shows the panel in a frame from these places.
const OFFICE = 'https://*.office.com https://*.office365.com https://*.officeapps.live.com https://outlook.live.com https://*.microsoft.com https://*.cloud.microsoft https://*.sharepoint.com';
const addin = csp.replace("script-src 'self'", "script-src 'self' https://appsforoffice.microsoft.com").replace("frame-ancestors 'none'", `frame-ancestors ${OFFICE}`);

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
  rewrites: async () => [
    // Phones ask here which app belongs to this address, so a face or fingerprint works in the app too.
    ...([['assetlinks.json', 'assetlinks'], ['apple-app-site-association', 'apple']] as const).map(([file, name]) => ({ source: `/.well-known/${file}`, destination: `${process.env.API_URL ?? 'http://localhost:4200'}/api/well-known/${name}` })),
    { source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://localhost:4200'}/api/:path*` },
  ],
  headers: async () => [
    // Pages for frames get their own policy from src/proxy.ts.
    { source: '/((?!embed/|addin/).*)', headers: [{ key: 'Content-Security-Policy', value: csp }] },
    { source: '/addin/:path*', headers: [{ key: 'Content-Security-Policy', value: addin }] },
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
