'use client';
import { useEffect } from 'react';
/** Lets people put the app on their home screen. */
export function ServiceWorker() { useEffect(() => { if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register('/sw.js').catch(() => {}); }, []); return null; }
