import { api, json } from './api';
/** A random name for this browser, so the sender can tell when a link is opened somewhere else. It says nothing about the person. */
function visitor(): string { try { let v = localStorage.getItem('visitor'); if (!v || !/^[\w-]{16,64}$/.test(v)) localStorage.setItem('visitor', (v = crypto.randomUUID())); return v; } catch { return crypto.randomUUID(); } }
/** The secret part of the link is swapped for a cookie at once and removed from the address bar. */
export async function openGuest<T>(path: string): Promise<T> {
  const token = /#token=([\w-]+)/.exec(window.location.hash)?.[1];
  if (token) { window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search); await api(`${path}/open`, json({ token, visitor: visitor() })); }
  return api<T>(path);
}
