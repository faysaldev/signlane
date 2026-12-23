'use client';
import type { DocumentDetailDto, DocumentListDto, EnvelopeDetailDto } from '@/shared';
import { ArrowBendUpLeftIcon, FileTextIcon, PaperPlaneTiltIcon, SignatureIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Button } from '@/components/ui/button';
import { api, ApiError, errorMessage, json, uploadFile } from '@/lib/api';
import { fileSize, shortDate } from '@/lib/format';
import { AddinFrame } from './frame';
import { attachmentFile, type MailAttachment, type OfficeApi, openInBrowser } from './office';

const CAN_SIGN = /\.(pdf|docx?|xlsx?|pptx?|od[tsp]|rtf|jpe?g|png)$/i;
export function OutlookAddin() { return <AddinFrame app="OUTLOOK">{(o) => <Mail o={o} />}</AddinFrame>; }
function Mail({ o }: { o: OfficeApi }) {
  const read = () => (o.context.mailbox?.item?.attachments ?? []).filter((a) => !a.isInline && a.attachmentType === 'file' && CAN_SIGN.test(a.name));
  const [files, setFiles] = useState<MailAttachment[]>(read), [busy, setBusy] = useState(''), [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  // The panel can stay open while the person moves to another email.
  useEffect(() => { o.context.mailbox?.addHandlerAsync('itemChanged', () => { setFiles(read()); setNote(null); }); }, [o]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data } = useSWR<DocumentListDto>('/documents?status=COMPLETED&pageSize=5&page=1', api);
  const run = async (key: string, fn: () => Promise<string>) => { setBusy(key); setNote(null); try { setNote({ bad: false, text: await fn() }); } catch (e) { setNote({ bad: true, text: e instanceof ApiError ? errorMessage(e) : 'Outlook did not let us read this file. Open the email again.' }); } setBusy(''); };
  const take = (a: MailAttachment, send: boolean) => run(a.id + send, async () => {
    const d = await uploadFile<DocumentDetailDto>(await attachmentFile(o, a)); 
    openInBrowser(o, send ? `/envelopes/${(await api<EnvelopeDetailDto>('/envelopes', json({ documentId: d.id }))).id}` : `/documents/${d.id}`);
    return send ? 'Ready. Choose who signs in the browser window we opened.' : 'Ready. Sign it in the browser window we opened, then come back to reply with it.';
  });
  const reply = (id: string, name: string) => run(id, async () => { const { url } = await api<{ url: string }>(`/documents/${id}/file?kind=final&download=1`); o.context.mailbox!.item!.displayReplyForm({ htmlBody: 'Please find the signed document attached.', attachments: [{ type: 'file', name: `${name}.pdf`, url }] }); return 'Your reply is open, with the signed copy attached.'; });
  return <><section className="space-y-3"><h1 className="text-xl">Files in this email</h1>
    {note && <p role="status" className={`rounded-xl p-3 text-sm ${note.bad ? 'bg-danger-soft text-destructive' : 'bg-good-soft'}`}>{note.text}</p>}
    {files.length ? <ul className="space-y-3">{files.map((a) => <li key={a.id} className="space-y-3 rounded-2xl border bg-tile p-3"><p className="flex items-center gap-2 text-sm"><FileTextIcon size={20} className="shrink-0" /><span className="min-w-0 flex-1 truncate font-medium">{a.name}</span><span className="shrink-0 text-xs text-muted-foreground">{fileSize(a.size)}</span></p><div className="grid gap-2 min-[340px]:grid-cols-2"><Button size="sm" disabled={!!busy} aria-label={`Sign ${a.name} myself`} onClick={() => void take(a, false)}><SignatureIcon />{busy === `${a.id}false` ? 'One moment' : 'Sign it myself'}</Button><Button size="sm" variant="outline" disabled={!!busy} aria-label={`Send ${a.name} for signature`} onClick={() => void take(a, true)}><PaperPlaneTiltIcon />{busy === `${a.id}true` ? 'One moment' : 'Send to sign'}</Button></div></li>)}</ul>
      : <p className="rounded-2xl bg-tile p-4 text-sm text-muted-foreground">This email has no file that can be signed. PDF, Word, Excel, PowerPoint and pictures work.</p>}</section>
    {!!data?.items.length && <section className="space-y-3"><h2 className="text-base">Reply with a signed copy</h2><ul className="space-y-2">{data.items.map((d) => <li key={d.id} className="flex items-center gap-3 rounded-2xl border bg-tile p-3"><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{d.name}</span><span className="block text-xs text-muted-foreground">{shortDate(d.completedAt!)}</span></span><Button size="sm" variant="outline" disabled={!!busy} aria-label={`Reply with ${d.name}`} onClick={() => void reply(d.id, d.name)}><ArrowBendUpLeftIcon />Reply</Button></li>)}</ul></section>}</>;
}
