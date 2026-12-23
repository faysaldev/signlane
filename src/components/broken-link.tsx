'use client';
import Link from 'next/link';
import { type ReactNode, useSyncExternalStore } from 'react';
import { Folder } from '@/components/art/folder';
import { Button } from '@/components/ui/button';
import { token } from '@/shared';

const listen = (f: () => void) => { window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); };
/** The token after the # in an emailed link: undefined before the page has read it, null when it is missing or cut off. */
export const useLinkToken = () => useSyncExternalStore(listen, () => { const t = token.safeParse(new URLSearchParams(location.hash.slice(1)).get('token')); return t.success ? t.data : null; }, () => undefined);
export const BrokenLink = ({ title, children, href, action }: { title: string; children: ReactNode; href: string; action: string }) => <div className="flex flex-col items-center gap-5 text-center"><Folder tone="blue" /><h1 className="text-3xl">{title}</h1><p className="text-muted-foreground">{children}</p><Button asChild size="lg" className="w-full"><Link href={href}>{action}</Link></Button></div>;
