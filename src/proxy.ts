import { type NextRequest, NextResponse } from 'next/server';
import { contentPolicy } from '@/lib/policy';
import { API, site } from '@/lib/site';

// The panels inside Outlook and Word. Microsoft asks for its own copy of the script, and shows the panel in a frame from these places.
const OFFICE = 'https://*.office.com https://*.office365.com https://*.officeapps.live.com https://outlook.live.com https://*.microsoft.com https://*.cloud.microsoft https://*.sharepoint.com';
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
  const { pathname, search } = req.nextUrl, host = (req.headers.get('host') ?? '').toLowerCase(), about = await site(), main = about && new URL(about.appUrl), files = about?.files;
  if (main && host !== main.host && !GUEST.test(pathname) && (await isTeamSite(host))) return NextResponse.redirect(new URL(pathname + search, main));
  const page = (policy: string) => { const res = NextResponse.next(); res.headers.set('Content-Security-Policy', policy); return res; };
  if (pathname.startsWith('/addin/')) return page(contentPolicy({ files, script: 'https://appsforoffice.microsoft.com', frames: OFFICE }));
  if (!pathname.startsWith('/embed/')) return page(contentPolicy({ files }));
  const id = /^\/embed\/(?:sign|envelope)\/([0-9a-f-]{36})$/i.exec(pathname)?.[1];
  // Only the sites a team listed may show its pages in a frame.
  const origins = id ? await fetch(`${API}/api/public/embed/${id}`, { cache: 'no-store' }).then(async (r) => (r.ok ? ((await r.json()) as { origins: string[] }).origins : []), () => []) : [];
  const safe = origins.filter((o) => /^https?:\/\/[a-z0-9.:[\]-]+$/i.test(o));
  return page(contentPolicy({ files, frames: safe.join(' ') || undefined }));
}
export const config = { matcher: ['/((?!api/|_next/|pdfjs/|fonts/|icons/|.*\\.(?:svg|png|js|webmanifest|ico)$).*)'] };
