'use client';
import type { Language } from '@/shared';
import { useEffect, useState } from 'react';
import { Folder } from '@/components/art/folder';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { browserLang, LangProvider, useT } from '@/lib/lang';
import { dropHeld, useHeld } from '@/lib/offline';

export const KEPT = 'Your answers are kept on this device and sent as soon as you are connected. Nothing is final until then.', AGAIN = 'Open the link in your email again, then we send your answers.';
/** What people see without internet, with the finished answers that wait on this device. */
export function Offline() { const [lang, setLang] = useState<Language>('en'); useEffect(() => setLang(browserLang()), []); return <LangProvider lang={lang}><Body /></LangProvider>; }
function Body() {
  const t = useT(), items = useHeld();
  return <main id="main" className="flex min-h-dvh flex-col items-center gap-10 bg-frame p-4 pt-8"><Logo /><div className="my-auto flex w-full max-w-lg flex-col items-center gap-5 rounded-panel bg-raised px-6 py-12 text-center shadow-soft sm:px-12"><Folder tone="blue" /><h1 className="text-3xl">{t('You are offline')}</h1>
    <p className="text-muted-foreground">{t(items?.length ? KEPT : 'Documents are not kept on this device. Connect to the internet and open the page again.')}</p>
    {!!items?.length && <ul className="w-full space-y-2 text-left">{items.map((h) => <li key={h.id} className="flex items-center gap-3 rounded-2xl border bg-tile p-4 text-sm"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{h.title}</span><span className="block text-muted-foreground">{t(h.problem ?? (h.link ? AGAIN : 'Waiting to be sent'))}</span></span>{h.problem && <Button size="sm" variant="outline" onClick={() => void dropHeld(h.id)}>{t('Remove')}</Button>}</li>)}</ul>}
    <Button variant="outline" onClick={() => window.location.reload()}>{t('Try again')}</Button></div></main>;
}
/** Sends what waits while someone uses another page of the app. */
export function SendWaiting() { useHeld(); return null; }
