'use client';
import { APP_NAME, MAX_UPLOAD_BYTES, type VerifyDto } from '@/shared';
import { CheckCircleIcon, FilePdfIcon, QuestionIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import Link from 'next/link';
import { useState } from 'react';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { api, errorMessage, json } from '@/lib/api';
import { dateTime, plural } from '@/lib/format';

type Result = { name: string; kind: 'valid'; info: VerifyDto } | { name: string; kind: 'altered' | 'unknown' } | { name: string; kind: 'error'; text: string };
const LOOK = {
  valid: { icon: CheckCircleIcon, color: '#1a7a3c', bg: '#EDF9D4', title: 'This PDF has not been changed' },
  altered: { icon: WarningCircleIcon, color: '#B3262D', bg: '#FDF1F0', title: 'This PDF was changed after signing' },
  unknown: { icon: QuestionIcon, color: '#50504B', bg: '#F1F1EC', title: `We have no record of this PDF` },
  error: { icon: WarningCircleIcon, color: '#B3262D', bg: '#FDF1F0', title: 'We could not check this file' },
} as const;
// Only the server's fingerprint match can return "valid". Recognize the signature dictionary
// on earlier exports as well, even when the product name in that dictionary predates SignLane.
function hasDocumentSeal(bytes: ArrayBuffer) {
  const pdf = new TextDecoder('latin1').decode(bytes);
  return pdf.includes(`${APP_NAME} document seal`) ||
    /\/Reason \((?:Signed by the owner|Everyone finished signing|Accepted by the client)\)[\s\S]{0,1024}\/Name \([^()\r\n]{1,80} document seal\)/.test(pdf);
}

export function Checker() {
  const [result, setResult] = useState<Result | null>(null), [busy, setBusy] = useState(false), [over, setOver] = useState(false);
  async function check(file?: File) {
    if (!file || busy) return;
    setBusy(true); setResult(null);
    const { name } = file;
    try {
      if (file.size > MAX_UPLOAD_BYTES * 2) throw new Error('size');
      const bytes = await file.arrayBuffer(), hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      const info = await api<VerifyDto>('/verify', json({ sha256: [...hash].map((b) => b.toString(16).padStart(2, '0')).join('') }));
      // Our seal is in the file but the fingerprint is unknown, so something in it changed.
      setResult(info.valid ? { name, kind: 'valid', info } : { name, kind: hasDocumentSeal(bytes) ? 'altered' : 'unknown' });
    } catch (e) { setResult({ name, kind: 'error', text: e instanceof Error && e.message === 'size' ? 'This file is too large to check here.' : errorMessage(e) }); }
    setBusy(false);
  }
  const look = result && LOOK[result.kind];
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center gap-10 bg-frame p-4 pt-8">
      <Link href="/" className="rounded-lg"><Logo /></Link>
      <div className="my-auto w-full max-w-xl animate-enter space-y-6 rounded-panel bg-white p-6 text-center shadow-soft sm:p-12">
        <h1 className="text-3xl">Check a signed PDF</h1>
        <p className="text-muted-foreground">Find out whether a PDF completed with {APP_NAME} is still exactly as it was signed. The file stays on your device. Only its fingerprint is sent to us.</p>
        <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void check(e.dataTransfer.files[0]); }} className={cn('flex cursor-pointer flex-col items-center gap-3 rounded-card border border-dashed border-[#c9c9c1] bg-tile p-10 transition-[background-color,border-color] duration-200 focus-within:ring-2 focus-within:ring-ring hover:border-ring', over && 'border-ring bg-[#EDF9D4]')}>
          <FilePdfIcon size={36} className="text-[#D83A41]" /><span className="font-medium">{busy ? 'Checking' : 'Choose a PDF or drop it here'}</span>
          <input type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="PDF to check" onChange={(e) => { void check(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        <div role="status">{look && result && <div className="animate-enter space-y-2 rounded-card p-6" style={{ background: look.bg }}><look.icon size={34} weight="fill" className="mx-auto" style={{ color: look.color }} /><h2 className="text-xl">{look.title}</h2><p className="break-words text-sm text-menu">{result.kind === 'valid' ? `${result.name} was completed on ${dateTime(result.info.completedAt!)} and signed by ${plural(result.info.signedBy!, 'person', 'people')}.` : result.kind === 'altered' ? `${result.name} carries our seal, but it is not the file we made. Ask the sender for the original copy.` : result.kind === 'unknown' ? `${result.name} was not completed with ${APP_NAME}, or it is an unsigned copy.` : 'text' in result ? result.text : ''}</p></div>}</div>
      </div>
      <Button asChild variant="link" className="text-muted-foreground"><Link href="/">Go to the start page</Link></Button>
    </main>
  );
}
