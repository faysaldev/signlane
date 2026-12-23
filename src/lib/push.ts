import type { DevicesDto } from '@/shared';
import { api, json } from './api';
import { bridge } from './native';

const KEY = 'alerts:address';
const remember = (v: string | null) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* storage can be switched off */ } };
const known = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const deviceLabel = () => { const ua = navigator.userAgent; return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android phone' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows computer' : 'This computer'; };
const registration = async () => ('serviceWorker' in navigator ? ((await navigator.serviceWorker.getRegistration()) ?? null) : null);
export type AlertState = 'on' | 'off' | 'blocked' | 'unsupported';
export async function alertState(): Promise<AlertState> {
  const native = bridge();
  if (native) return !native.Plugins.FirebaseMessaging ? 'unsupported' : known() ? 'on' : 'off';
  const reg = await registration();
  if (!reg || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return known() && (await reg.pushManager.getSubscription()) ? 'on' : 'off';
}
/** Asks the phone or browser for permission. Only ever called after someone pressed a button. */
export async function startAlerts(): Promise<AlertState> {
  const app = bridge()?.Plugins.FirebaseMessaging, name = deviceLabel();
  if (app) {
    if ((await app.requestPermissions()).receive !== 'granted') return 'blocked';
    const { token } = await app.getToken();
    await api('/devices', json({ kind: 'APP', token, name })); remember(token); return 'on';
  }
  if ((await Notification.requestPermission()) !== 'granted') return Notification.permission === 'denied' ? 'blocked' : 'off';
  const reg = (await registration())!, { key } = await api<DevicesDto>('/devices'), bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const sub = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })).toJSON();
  await api('/devices', json({ kind: 'WEB', endpoint: sub.endpoint, p256dh: sub.keys!.p256dh, auth: sub.keys!.auth, name }));
  remember(sub.endpoint!); return 'on';
}
/** Also runs before logging out, so the next person on this device does not get these alerts. */
export async function stopAlerts(): Promise<void> {
  const address = known();
  if (!address) return;
  await api('/devices/end', json({ address })); remember(null);
  if (!bridge()) await (await (await registration())?.pushManager.getSubscription())?.unsubscribe();
}
