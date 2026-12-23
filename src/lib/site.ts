import type { SiteDto } from '@/shared';

/** Where the backend answers. It is the only setting this project has. */
export const API = process.env.API_ORIGIN!;
const LOCAL = 'http://localhost:3200';
const ask = async (init: RequestInit): Promise<SiteDto> => {
  const r = await fetch(`${API}/api/public/settings`, { ...init, signal: AbortSignal.timeout(3000) });
  if (!r.ok) throw new Error(`The backend answered ${r.status}`);
  const { appUrl, files } = (await r.json()) as SiteDto;
  return { appUrl: new URL(appUrl).origin, files: new URL(files).origin };
};

let known: SiteDto | null = null, until = 0, busy: Promise<void> | null = null;
/** The address of this site and of its files, as the backend knows them. Null while the backend has never answered. */
export async function site(): Promise<SiteDto | null> {
  if (Date.now() > until) busy ??= ask({ cache: 'no-store' }).then((v) => { known = v; until = Date.now() + 60_000; }, () => { if (known) until = Date.now() + 5000; }).finally(() => { busy = null; });
  // An older answer is good enough while a new one is on its way.
  if (!known) await busy;
  return known;
}
/**
 * For pages that are made ahead of time. The backend is often not reachable during a build, so a page from the build
 * counts as old after a second and is made again with the real address on its first visit.
 */
export const siteUrl = (): Promise<string> =>
  ask({ next: { revalidate: process.env.NEXT_PHASE === 'phase-production-build' ? 1 : 60 } } as RequestInit).then((v) => v.appUrl, () => LOCAL);
