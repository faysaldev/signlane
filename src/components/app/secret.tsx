'use client';
import { CopyIcon } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { copyText } from './parts';

/** A value to copy into another program. */
export function CopyRow({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  return <div className="min-w-0"><p className="mb-1 text-sm font-medium">{label}</p><div className="flex items-center gap-2 rounded-xl border bg-white p-1.5 pl-3"><code data-secret={secret || undefined} tabIndex={0} className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded font-mono text-xs">{value}</code><Button type="button" size="sm" variant="ghost" aria-label={`Copy ${label.toLowerCase()}`} onClick={() => void copyText(value, 'Copied.')}><CopyIcon />Copy</Button></div></div>;
}
/** Shown once, right after it is made. */
export function SecretOnce({ label, value, text, done }: { label: string; value: string; text: string; done: () => void }) {
  return <div className="space-y-4"><p className="text-sm text-muted-foreground">{text}</p><CopyRow label={label} value={value} secret /><Button className="w-full" onClick={done}>I saved it</Button></div>;
}
