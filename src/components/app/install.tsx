'use client';
import { useEffect } from 'react';
import { bridge, ownPath } from '@/lib/native';
/** Lets people put the app on their home screen, and keeps the offline page ready. */
export function ServiceWorker() { useEffect(() => { if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register('/sw.js').catch(() => {}); }, []); return null; }
/** In the phone app: a tapped alert and a link from an email open their page. */
export function PhoneApp() {
  useEffect(() => {
    const b = bridge(); if (!b) return;
    const go = (path: string | null) => { if (path) window.location.assign(path); };
    const own = (url: string | undefined) => { try { const u = new URL(url!); return u.host === location.host ? ownPath(u.pathname + u.search + u.hash) : null; } catch { return null; } };
    const on = [b.Plugins.FirebaseMessaging?.addListener('notificationActionPerformed', (v) => go(ownPath(v.notification?.data?.path))), b.Plugins.App?.addListener('appUrlOpen', (v) => go(own(v.url)))];
    // The link that started the app is told again on every page, so it counts once.
    void b.Plugins.App?.getLaunchUrl().then((v) => { if (v?.url && sessionStorage.getItem('launch') !== v.url) { sessionStorage.setItem('launch', v.url); go(own(v.url)); } }).catch(() => {});
    return () => { for (const l of on) void Promise.resolve(l).then((x) => x?.remove()); };
  }, []);
  return null;
}
