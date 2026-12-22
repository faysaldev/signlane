import 'server-only';
/** The site in the address counts only when the team allows it. The browser enforces the same list through the security policy. */
export async function allowedOrigin(id: string, search: Promise<Record<string, string | string[] | undefined>>): Promise<string | null> {
  const { origin } = await search;
  if (typeof origin !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const res = await fetch(`${process.env.API_ORIGIN}/api/public/embed/${id}`, { cache: 'no-store' }).catch(() => null);
  return res?.ok && ((await res.json()) as { origins: string[] }).origins.includes(origin) ? origin : null;
}
