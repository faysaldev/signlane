import { z } from 'zod';
import { BN } from './i18n-bn';
import { ROWS as BASE } from './i18n-text';

type Row = readonly string[];
const ROWS: Row[] = BASE.map((r) => [...r, BN[r[0]] ?? r[0]]);

export const LANGUAGES = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', pt: 'Português', bn: 'বাংলা' } as const;
export type Language = keyof typeof LANGUAGES;
export const language = z.enum(['en', 'es', 'fr', 'de', 'pt', 'bn']);
const AT: Record<Language, number> = { en: 0, es: 1, fr: 2, de: 3, pt: 4, bn: 5 };
const exact = new Map<string, Row>(ROWS.map((r) => [r[0]!, r]));
/** Sentences with a value inside, so text the server already filled in can still be recognised. */
const patterns = ROWS.filter((r) => r[0]!.includes('{')).map((r) => {
  const names: string[] = [];
  const source = r[0]!.split(/(\{[a-z]+\})/).map((p) => (/^\{[a-z]+\}$/.test(p) ? (names.push(p.slice(1, -1)), '(.+)') : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('');
  return { row: r, names, regex: new RegExp(`^${source}$`, 's') };
}).sort((a, b) => b.row[0]!.length - a.row[0]!.length);
const fill = (text: string, vars: Record<string, string | number>) => text.replace(/\{([a-z]+)\}/g, (whole, k: string) => (Object.hasOwn(vars, k) ? String(vars[k]) : whole));

/** English in, the person's language out. Text without a translation stays English rather than disappearing. */
export function translate(lang: Language, text: string, vars: Record<string, string | number> = {}): string {
  if (lang === 'en') return fill(text, vars);
  const row = exact.get(text);
  if (row) return fill(row[AT[lang]]!, vars);
  for (const p of patterns) {
    const m = p.regex.exec(text);
    if (m) return fill(p.row[AT[lang]]!, Object.fromEntries(p.names.map((n, i) => [n, exact.has(m[i + 1]!) ? exact.get(m[i + 1]!)![AT[lang]]! : m[i + 1]!])));
  }
  return fill(text, vars);
}
export const translator = (lang: Language) => (text: string, vars?: Record<string, string | number>) => translate(lang, text, vars);
export type Translate = ReturnType<typeof translator>;
export const LOCALES: Record<Language, string> = { en: 'en-GB', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', pt: 'pt-BR', bn: 'bn-BD' };
