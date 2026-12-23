'use client';
import { BellIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { cn } from 'cn';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, json } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useNotifications } from '@/lib/hooks';

export function Bell() {
  const { data, mutate } = useNotifications(), items = data?.items ?? [], unread = items.filter((n) => !n.read).length;
  const read = async () => { if (!unread) return; await api('/notifications/read', json()).catch(() => {}); };
  return (
    <DropdownMenu onOpenChange={(o) => { if (o) void read(); else void mutate(); }}>
      <DropdownMenuTrigger aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'} className="relative rounded-xl border p-2.5 transition-colors duration-200 hover:bg-segment"><BellIcon size={18} />{unread > 0 && <span key={unread} className="absolute -right-1 -top-1 flex h-5 min-w-5 animate-enter items-center justify-center rounded-full bg-primary px-1 text-xs font-medium text-primary-foreground ring-2 ring-panel">{unread}</span>}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-96 w-80 max-w-[calc(100vw-2rem)]">
        {items.length ? items.map((n) => <DropdownMenuItem key={n.id} asChild><Link href={n.path} className="flex items-start gap-3 py-2.5"><span aria-hidden className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-ring')} /><span className="min-w-0"><span className="block break-words">{n.text}</span><span className="block text-xs text-muted-foreground">{timeAgo(n.createdAt)}</span></span></Link></DropdownMenuItem>) : <p className="px-4 py-8 text-center text-sm text-muted-foreground">You have no notifications yet.</p>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
