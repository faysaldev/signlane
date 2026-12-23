'use client';
import { DEFAULT_PREFS, type Prefs, type UserDto } from '@/shared';
import { useCallback, useEffect } from 'react';
import { toast } from 'sonner';
import { mutate } from 'swr';
import { api, errorMessage, json } from './api';
import { useMe } from './hooks';
import { KEY } from './theme';

/** What this person set up for themselves. A change shows at once and is taken back if it cannot be saved. */
export function usePrefs() {
  const { data: me } = useMe(), prefs = me?.prefs ?? DEFAULT_PREFS;
  const save = useCallback(async (part: Partial<Prefs>) => {
    const put = (p: Partial<Prefs>) => mutate<UserDto>('/me', (u) => u && { ...u, prefs: { ...u.prefs, ...p } }, { revalidate: false });
    void put(part);
    try { await api('/me/prefs', json(part, 'PATCH')); } catch (e) { toast.error(errorMessage(e)); void mutate('/me'); }
  }, []);
  return { prefs, save };
}
/** Dark is only for the app itself. The website and the pages for signers and clients stay light. */
export function useTheme() {
  const { data: me } = useMe(), theme = me?.prefs.theme;
  useEffect(() => {
    let now: string = theme ?? 'light';
    try { if (theme) localStorage.setItem(KEY, theme); else now = localStorage.getItem(KEY) ?? 'light'; } catch { /* storage can be switched off */ }
    const system = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => document.documentElement.classList.toggle('dark', now === 'dark' || (now === 'system' && system.matches));
    apply(); system.addEventListener('change', apply);
    return () => system.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => () => document.documentElement.classList.remove('dark'), []);
}
