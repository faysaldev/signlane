'use client';
import { type Language, LANGUAGES } from '@/shared';
import { GlobeIcon } from '@phosphor-icons/react';
import { useLang, useT } from '@/lib/lang';

/** Changes the words around the document, never the document itself. */
export function LanguagePicker({ set }: { set: (l: Language) => void }) {
  const lang = useLang(), t = useT();
  return <label className="relative flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 sm:pr-0 text-sm text-menu focus-within:ring-[3px] focus-within:ring-ring/50 hover:bg-segment"><GlobeIcon size={18} aria-hidden /><span className="sr-only">{t('Language')}</span><select value={lang} onChange={(e) => set(e.target.value as Language)} className="h-10 rounded-lg bg-transparent pr-1 outline-none max-sm:absolute max-sm:inset-0 max-sm:opacity-0">{Object.entries(LANGUAGES).map(([k, name]) => <option key={k} value={k} lang={k}>{name}</option>)}</select></label>;
}
