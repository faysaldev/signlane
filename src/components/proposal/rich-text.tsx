'use client';
import { type RichText, VARIABLES } from '@/shared';
import { BracketsCurlyIcon, type Icon, LinkIcon, LinkBreakIcon, ListBulletsIcon, ListNumbersIcon, MinusIcon, QuotesIcon, TextBIcon, TextItalicIcon, TextStrikethroughIcon, TextUnderlineIcon } from '@phosphor-icons/react';
import Placeholder from '@tiptap/extension-placeholder';
import { Plugin } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { type Editor, EditorContent, Extension, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { cn } from 'cn';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { FormField } from '@/components/form';

const safeLink = (u: string) => /^(https?:\/\/|mailto:)/i.test(u);
/** Marks {{variables}} in the text, so it is clear that they will be replaced. */
const Variables = Extension.create({
  name: 'variables',
  addProseMirrorPlugins: () => [new Plugin({ props: { decorations: ({ doc }) => { const out: Decoration[] = []; doc.descendants((n, at) => { if (n.isText) for (const m of n.text!.matchAll(/\{\{\s*[a-z][a-z0-9_.]*\s*\}\}/g)) out.push(Decoration.inline(at + m.index, at + m.index + m[0].length, { class: 'pp-variable' })); }); return DecorationSet.create(doc, out); } } })],
});
export function RichTextEdit({ value, onChange, label, custom = [], autoFocus, minimal, docked }: { value: RichText; onChange: (d: RichText) => void; label: string; /** Variables this proposal adds itself. */ custom?: string[]; autoFocus?: boolean; minimal?: boolean; /** Keeps the tools in place instead of floating above the text. */ docked?: boolean }) {
  const editor = useEditor({
    immediatelyRender: false, shouldRerenderOnTransaction: false, autofocus: autoFocus ? 'end' : false, content: value,
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] }, code: false, codeBlock: false, link: { openOnClick: false, protocols: ['mailto'], defaultProtocol: 'https', isAllowedUri: safeLink } }), Placeholder.configure({ placeholder: 'Write something' }), Variables],
    editorProps: { attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label, class: 'min-h-7 outline-none' } },
    onUpdate: ({ editor: e }) => onChange(e.getJSON() as RichText),
  });
  if (!editor) return <div className="min-h-7" />;
  return <div className="group/text relative"><Toolbar editor={editor} custom={custom} minimal={minimal} docked={docked} /><EditorContent editor={editor} /></div>;
}
const STYLES = [['Text', 0], ['Heading 1', 1], ['Heading 2', 2], ['Heading 3', 3]] as const;
function Toolbar({ editor, custom, minimal, docked }: { editor: Editor; custom: string[]; minimal?: boolean; docked?: boolean }) {
  const [linking, setLinking] = useState(false);
  const s = useEditorState({ editor, selector: ({ editor: e }) => ({ level: ([1, 2, 3] as const).find((l) => e.isActive('heading', { level: l })) ?? 0, bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), strike: e.isActive('strike'), link: e.isActive('link'), bulletList: e.isActive('bulletList'), orderedList: e.isActive('orderedList'), blockquote: e.isActive('blockquote') }) });
  const go = () => editor.chain().focus();
  const tool = (label: string, I: Icon, on: boolean | undefined, act: () => void) => <button key={label} type="button" title={label} aria-label={label} aria-pressed={on} onMouseDown={(e) => e.preventDefault()} onClick={act} className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg text-menu transition-colors duration-200 hover:bg-segment', on && 'bg-segment text-foreground')}><I size={17} /></button>;
  return (
    <div role="toolbar" aria-label="Text tools" className={cn('flex w-fit flex-wrap items-center gap-0.5 rounded-xl border bg-panel p-1', docked ? 'mb-3' : 'pointer-events-none invisible absolute bottom-full left-0 z-20 mb-2 max-w-full translate-y-1 opacity-0 shadow-lift transition-[opacity,transform,visibility] duration-300 ease-enter group-focus-within/text:pointer-events-auto group-focus-within/text:visible group-focus-within/text:translate-y-0 group-focus-within/text:opacity-100 max-sm:mb-5')} style={{ fontFamily: 'var(--font-jakarta)', fontSize: 14 }}>
      <select aria-label="Text style" value={s.level} onChange={(e) => { const l = Number(e.target.value); if (l) go().setHeading({ level: l as 1 }).run(); else go().setParagraph().run(); }} className="h-8 rounded-lg bg-transparent px-2 text-sm hover:bg-segment">{STYLES.map(([t, l]) => <option key={l} value={l}>{t}</option>)}</select>
      {tool('Bold', TextBIcon, s.bold, () => go().toggleBold().run())}{tool('Italic', TextItalicIcon, s.italic, () => go().toggleItalic().run())}{tool('Underline', TextUnderlineIcon, s.underline, () => go().toggleUnderline().run())}{tool('Strike through', TextStrikethroughIcon, s.strike, () => go().toggleStrike().run())}
      {s.link ? tool('Remove link', LinkBreakIcon, true, () => go().extendMarkRange('link').unsetLink().run()) : tool('Add link', LinkIcon, false, () => setLinking(true))}
      {tool('List', ListBulletsIcon, s.bulletList, () => go().toggleBulletList().run())}{tool('Numbered list', ListNumbersIcon, s.orderedList, () => go().toggleOrderedList().run())}
      {!minimal && <>{tool('Quote', QuotesIcon, s.blockquote, () => go().toggleBlockquote().run())}{tool('Line', MinusIcon, undefined, () => go().setHorizontalRule().run())}</>}
      <DropdownMenu><DropdownMenuTrigger aria-label="Insert a variable" title="Insert a variable" className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm text-menu hover:bg-segment"><BracketsCurlyIcon size={17} />Variable</DropdownMenuTrigger>
        <DropdownMenuContent className="max-h-80" onCloseAutoFocus={(e) => { e.preventDefault(); editor.commands.focus(); }}><DropdownMenuLabel>Filled in when you send</DropdownMenuLabel>{[...Object.entries(VARIABLES), ...custom.map((k) => [k, k.replaceAll('_', ' ')] as const)].map(([k, name]) => <DropdownMenuItem key={k} onSelect={() => { go().insertContent(`{{${k}}}`).run(); }}>{name}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
      <LinkDialog open={linking} close={() => setLinking(false)} set={(href) => { const c = go(); if (editor.state.selection.empty) c.insertContent({ type: 'text', text: href.replace(/^mailto:/, ''), marks: [{ type: 'link', attrs: { href } }] }).run(); else c.setLink({ href }).run(); }} />
    </div>
  );
}
function LinkDialog({ open, close, set }: { open: boolean; close: () => void; set: (href: string) => void }) {
  const [error, setError] = useState('');
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); e.stopPropagation();
    const t = String(new FormData(e.currentTarget).get('href')).trim(), href = /^[^\s@/]+@[^\s@]+$/.test(t) ? `mailto:${t}` : /^[a-z]+:/i.test(t) ? t : `https://${t}`;
    if (!t || !safeLink(href) || (!href.startsWith('mailto:') && !URL.canParse(href))) return setError('Enter a web or email address');
    setError(''); close(); set(href);
  };
  return <Dialog open={open} onOpenChange={(o) => { if (!o) { setError(''); close(); } }}><DialogContent><DialogTitle>Add a link</DialogTitle><DialogDescription>Links open in a new tab.</DialogDescription><form onSubmit={submit} noValidate className="space-y-4"><FormField label="Address" name="href" placeholder="example.com" autoFocus error={error} /><Button type="submit" className="w-full">Add link</Button></form></DialogContent></Dialog>;
}
