'use client';
import { QuestionIcon } from '@phosphor-icons/react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { usePrefs } from '@/lib/prefs';
import { Switch, useCan } from './parts';
import { useUpload } from './upload';

const EVENT = 'open-help';
const GO = [['O', 'Overview', '/dashboard'], ['F', 'My files', '/documents'], ['A', 'Agreements', '/envelopes'], ['I', 'To sign', '/inbox'], ['T', 'Templates', '/templates'], ['S', 'Settings', '/settings']] as const;
export const HelpButton = ({ className = 'rounded-xl border p-2.5 transition-colors duration-200 hover:bg-segment' }: { className?: string }) => <button type="button" aria-label="Help and shortcuts" onClick={() => window.dispatchEvent(new Event(EVENT))} className={className}><QuestionIcon size={18} /></button>;

const typing = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; return !!t?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]'); };
const Keys = ({ keys }: { keys: string[] }) => <span className="flex shrink-0 items-center gap-1">{keys.map((k) => <kbd key={k} className="min-w-7 rounded-md border bg-tile px-1.5 py-0.5 text-center font-sans text-xs">{k}</kbd>)}</span>;
/** The list of shortcuts, and the keys themselves. */
export function Help() {
  const [open, setOpen] = useState(false), { prefs, save } = usePrefs(), router = useRouter(), path = usePathname(), { pick } = useUpload(), send = useCan('send'), g = useRef(0);
  useEffect(() => { const show = () => setOpen(true); window.addEventListener(EVENT, show); return () => window.removeEventListener(EVENT, show); }, []);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!prefs.shortcuts) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented || typing(e)) return;
      const key = e.key.toLowerCase(), went = Date.now() - g.current < 1500 && GO.find(([k]) => k.toLowerCase() === key);
      g.current = key === 'g' ? Date.now() : 0;
      if (went) { e.preventDefault(); router.push(went[2]); } else if (key === '?') { e.preventDefault(); setOpen(true); } else if (key === 'u' && send) { e.preventDefault(); pick(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prefs.shortcuts, router, pick, send]);
  const row = (label: string, keys: string[]) => <li key={label} className="flex min-h-8 items-center justify-between gap-4"><span>{label}</span><Keys keys={keys} /></li>;
  return (
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85dvh] overflow-y-auto">
      <DialogTitle>Help and shortcuts</DialogTitle><DialogDescription>Upload a file, place the fields, then sign it yourself or send it to others. Everything you send is followed under Agreements.</DialogDescription>
      <div className="grid gap-x-10 gap-y-5 text-sm sm:grid-cols-2">
        <section className="space-y-2"><h3 className="text-base">Anywhere</h3><ul>{row('Search', ['Ctrl', 'K'])}{prefs.shortcuts && <>{row('This list', ['?'])}{send && row('Upload a file', ['U'])}</>}</ul>
          <h3 className="pt-2 text-base">While placing fields</h3><ul>{row('Undo', ['Ctrl', 'Z'])}{row('Redo', ['Ctrl', 'Shift', 'Z'])}{row('Copy a field', ['Ctrl', 'C'])}{row('Paste a field', ['Ctrl', 'V'])}{row('Remove a field', ['Delete'])}</ul></section>
        {prefs.shortcuts && <section className="space-y-2"><h3 className="text-base">Go to</h3><ul>{GO.map(([k, label]) => row(label, ['G', k]))}</ul></section>}
      </div>
      <Switch checked={prefs.shortcuts} onChange={(e) => void save({ shortcuts: e.target.checked })}>Use single key shortcuts</Switch>
      <p className="flex flex-wrap gap-x-5 border-t pt-4 text-sm">{[['/help', 'Read the guides'], ['/faq', 'Questions and answers'], ['/contact', 'Write to us']].map(([href, label]) => <a key={href} href={href} target="_blank" rel="noreferrer" className="py-1 underline">{label}</a>)}</p>
    </DialogContent></Dialog>
  );
}
