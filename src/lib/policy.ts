/** What pages may load. The place files come from is only known once the backend answered, so pages get theirs in src/proxy.ts. */
export function contentPolicy({ files = '', script = '', frames = "'none'" }: { files?: string; script?: string; frames?: string } = {}): string {
  const dev = process.env.NODE_ENV === 'development', join = (...x: string[]) => x.filter(Boolean).join(' ');
  return [
    "default-src 'self'",
    join("script-src 'self'", script, "'unsafe-inline' 'wasm-unsafe-eval'", dev ? "'unsafe-eval'" : ''),
    "style-src 'self' 'unsafe-inline'",
    join("img-src 'self' blob: data:", files),
    "font-src 'self' data:",
    join("connect-src 'self' blob:", files, dev ? 'ws:' : ''),
    "worker-src 'self' blob:",
    // Videos, booking pages and slides in proposals are loaded only after a click, and only from these sites (embedOf in src/shared).
    'frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://calendly.com https://cal.com https://calendar.google.com https://meetings.hubspot.com https://www.loom.com https://docs.google.com https://embed.figma.com',
    "object-src 'none'", "base-uri 'self'", "form-action 'self'", `frame-ancestors ${frames}`,
  ].join('; ');
}
