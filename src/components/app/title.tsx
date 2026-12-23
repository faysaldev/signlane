'use client';
import { PencilSimpleIcon, WarningIcon } from '@phosphor-icons/react';
import { type FormEvent, useRef, useState } from 'react';
import { toast } from 'sonner';
import { errorMessage } from '@/lib/api';

/** The name at the top of an open document or agreement. Click it to change it. */
export function EditableTitle({ value, what, max = 200, onSave }: { value: string; what: string; max?: number; onSave: (next: string) => void | Promise<void> }) {
  const [text, setText] = useState<string | null>(null), pencil = useRef<HTMLButtonElement>(null), left = useRef(false);
  const open = () => { left.current = false; setText(value); };
  const close = (focus: boolean) => { left.current = true; setText(null); if (focus) requestAnimationFrame(() => pencil.current?.focus()); };
  async function save(focus: boolean) {
    if (left.current || text === null) return;
    const next = text.trim(); close(focus);
    if (!next || next === value) return;
    try { await onSave(next); } catch (e) { toast.error(errorMessage(e)); }
  }
  if (text !== null) return <form onSubmit={(e: FormEvent) => { e.preventDefault(); void save(true); }}><input autoFocus aria-label={`Name of this ${what}`} value={text} maxLength={max} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={() => void save(false)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(true); } }} className="-ml-2 h-8 w-full max-w-md rounded-lg border border-input bg-panel px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50" /></form>;
  return <div className="flex min-w-0 items-center gap-1"><h1 title="Click to rename" onClick={open} className="cursor-text truncate rounded text-base">{value || 'Untitled'}</h1><button ref={pencil} type="button" aria-label={`Rename this ${what}`} onClick={open} className="shrink-0 rounded-md p-1 text-menu transition-colors duration-200 hover:bg-segment"><PencilSimpleIcon size={14} /></button></div>;
}
export const OtherTab = ({ what }: { what: string }) => <p role="status" className="flex items-center justify-center gap-2 bg-warn-soft px-4 py-2 text-center text-sm text-warn"><WarningIcon size={16} className="shrink-0" />This {what} is also open in another tab. Work in one tab only, or your latest changes may not be saved.</p>;
