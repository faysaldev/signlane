'use client';
import type { SettingsDto } from '@/shared';
import { cn } from 'cn';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useEmbedded } from '@/lib/embed-context';
import { useMe } from '@/lib/hooks';
import { useCan } from './parts';
import { PageFrame } from './shell';

/** What the team switched on. Not asked for inside another site, where only the envelope itself can be read. */
export function useSettings() { const embedded = useEmbedded(), { data: me } = useMe(); return useSWR<SettingsDto>(!embedded && me && !me.needs ? '/admin/settings' : null, api, { revalidateOnFocus: false }); }
const PAGES = [{ href: '/settings', label: 'You', needs: null }, { href: '/settings/apps', label: 'Devices and apps', needs: null }, { href: '/settings/security', label: 'Security', needs: 'transfer' }, { href: '/settings/data', label: 'Data', needs: 'transfer' }, { href: '/settings/log', label: 'Team history', needs: 'team' }] as const;
export function SettingsFrame({ children }: { children: ReactNode }) {
  const path = usePathname(), can = { transfer: useCan('transfer'), team: useCan('team') }, shown = PAGES.filter((p) => !p.needs || can[p.needs]);
  const here = PAGES.find((p) => p.href === path);
  return <PageFrame title="Settings" tab={here && here.href !== '/settings' ? `${here.label}, settings` : 'Settings'}>{shown.length > 1 && <nav aria-label="Settings" className="flex w-fit max-w-full overflow-x-auto rounded-xl bg-segment p-1">{shown.map((p) => <Link key={p.href} href={p.href} aria-current={path === p.href ? 'page' : undefined} className={cn('flex h-8 shrink-0 items-center rounded-lg px-3 text-sm transition-[background-color,box-shadow] duration-200', path === p.href ? 'bg-raised shadow-soft' : 'text-menu hover:text-foreground')}>{p.label}</Link>)}</nav>}{children}</PageFrame>;
}
