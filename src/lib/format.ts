const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
export function timeAgo(iso: string): string {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  if (s > -60) return 'just now';
  for (const [unit, size] of [['day', 86400], ['hour', 3600], ['minute', 60]] as const) if (-s >= size) return -s > 7 * 86400 ? shortDate(iso) : rtf.format(Math.round(s / size), unit);
  return 'just now';
}
/** The time zone someone chose in their settings. Without one, the device decides. */
let zone: string | undefined;
export const setZone = (z: string | undefined) => { zone = z || undefined; };
// A plain day, such as the end of a contract, is the same day everywhere.
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: iso.length === 10 ? 'UTC' : zone });
export const dateTime = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: zone, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
/** The day and time on the clock in the chosen time zone, as date and time inputs want them. */
export function clock(at: Date): { day: string; time: string } { const [day, time] = at.toLocaleString('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).split(' '); return { day: day!, time: time! }; }
/** The moment when that clock shows this day and time. */
export function moment(day: string, time: string): Date {
  const wanted = Date.parse(`${day}T${time}:00Z`);
  let at = wanted;
  // The second round corrects a change to or from summer time in between.
  for (let i = 0; i < 2; i++) { const c = clock(new Date(at)); at += wanted - Date.parse(`${c.day}T${c.time}:00Z`); }
  return new Date(at);
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const pages = (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`;
export function fileSize(b: number): string { return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`; }
