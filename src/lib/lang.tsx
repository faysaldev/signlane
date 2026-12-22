'use client';
import { type Language, LANGUAGES, LOCALES, translator } from '@/shared';
import { createContext, type ReactNode, use, useEffect, useMemo } from 'react';

/** The dashboard is in English. The pages people sign on put their own language here. */
const Ctx = createContext<Language>('en');
export function LangProvider({ lang, children }: { lang: Language; children: ReactNode }) {
  // Dialogs are drawn outside this part of the page, so the whole page says which language it is in.
  useEffect(() => { document.documentElement.lang = lang; return () => { document.documentElement.lang = 'en'; }; }, [lang]);
  return <Ctx value={lang}>{children}</Ctx>;
}
export const useLang = () => use(Ctx);
export function useT() { const lang = useLang(); return useMemo(() => translator(lang), [lang]); }
export function useDate() { const lang = useLang(); return (iso: string) => new Date(iso).toLocaleDateString(LOCALES[lang], { day: '2-digit', month: 'short', year: 'numeric' }); }
/** What the browser prefers, for pages shown before we know who opened them. */
export function browserLang(): Language { for (const l of navigator.languages) { const x = l.slice(0, 2).toLowerCase(); if (Object.hasOwn(LANGUAGES, x)) return x as Language; } return 'en'; }
