import { EMBED_SOURCE } from '@/shared/brand';

/** Messages for the site that shows this page in a frame. They only ever go to the address the team allowed. */
export type EmbedEvent = 'ready' | 'signed' | 'declined' | 'closed' | 'sent' | 'saved' | 'expired';
export function tell(origin: string | undefined, type: EmbedEvent, id: string): void { if (origin && window.parent !== window) window.parent.postMessage({ source: EMBED_SOURCE, type, id }, origin); }
/** A frame that is reloaded goes on with the same session, because its link works only once. */
export function keepSession(id: string, session: string): void { try { sessionStorage.setItem(`embed:${id}`, session); } catch { /* storage can be switched off */ } }
export function keptSession(id: string): string | null { try { return sessionStorage.getItem(`embed:${id}`); } catch { return null; } }
