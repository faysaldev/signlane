import { type NextRequest, NextResponse } from 'next/server';

const API = process.env.API_ORIGIN!, POLICY = process.env.CONTENT_POLICY!;
/** What people reach on a team's own domain. Everything else belongs to the main address. */
const GUEST = /^\/(sign|embed|p|r|n|f|verify|privacy|terms|offline)(\/|$)/;
const known = new Map<string, { team: boolean; until: number }>();
async function isTeamSite(host: string): Promise<boolean> {
  const hit = known.get(host);
  if (hit && hit.until > Date.now()) return hit.team;
  const team = await fetch(`${API}/api/public/site?domain=${encodeURIComponent(host)}`, { cache: 'no-store' }).then((r) => r.ok, () => false);
  if (known.size > 1000) known.clear();
  known.set(host, { team, until: Date.now() + 60_000 });
  return team;
}
export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl, host = (req.headers.get('host') ?? '').toLowerCase(), main = process.env.APP_URL && new URL(process.env.APP_URL);
  if (main && host !== main.host && !GUEST.test(pathname) && (await isTeamSite(host))) return NextResponse.redirect(new URL(pathname + search, main));
  const id = /^\/embed\/(?:sign|envelope)\/([0-9a-f-]{36})$/i.exec(pathname)?.[1];
  if (!pathname.startsWith('/embed')) return NextResponse.next();
  // Only the sites a team listed may show its pages in a frame.
  const origins = id ? await fetch(`${API}/api/public/embed/${id}`, { cache: 'no-store' }).then(async (r) => (r.ok ? ((await r.json()) as { origins: string[] }).origins : []), () => []) : [];
  const safe = origins.filter((o) => /^https?:\/\/[a-z0-9.:[\]-]+$/i.test(o));
  const res = NextResponse.next();
  res.headers.set('Content-Security-Policy', POLICY.replace("frame-ancestors 'none'", `frame-ancestors ${safe.length ? safe.join(' ') : "'none'"}`));
  return res;
}
export const config = { matcher: ['/((?!api/|_next/|pdfjs/|fonts/|icons/|.*\\.(?:svg|png|js|webmanifest|ico)$).*)'] };
