'use client';
import { ArrowUpRightIcon, CloudArrowUpIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DocCard } from '@/components/app/doc-card';
import { DocTable } from '@/components/app/doc-table';
import { PageFrame } from '@/components/app/shell';
import { useCan } from '@/components/app/parts';
import { useSendNew, useUpload } from '@/components/app/upload';
import { Folder, SignaturePaper } from '@/components/art/folder';
import { documentHref } from '@/components/status';
import { useDocuments, useInbox, useSignatures } from '@/lib/hooks';

const card = 'group stagger animate-enter flex flex-col items-center rounded-card border bg-tile px-4 pb-5 pt-5 text-center transition-[translate,box-shadow,border-color] duration-200 ease-enter hover:-translate-y-1 hover:border-white hover:shadow-lift focus-visible:shadow-lift';
export default function DashboardPage() {
  const router = useRouter(), { pick } = useUpload(), send = useSendNew(), may = useCan('send');
  const inbox = useInbox().data?.items.length ?? 0;
  const recent = useDocuments({ pageSize: 4 }).data;
  const draft = useDocuments({ status: 'DRAFT', pageSize: 1 }).data;
  const saved = useSignatures().data?.items.length ?? 0;
  const next = draft?.items[0];
  const waiting = inbox ? `${inbox} waiting for you` : draft ? (draft.total === 0 ? 'Nothing is waiting for you' : draft.total === 1 ? '1 draft to finish' : `${draft.total} drafts to finish`) : '\u00a0';
  return (
    <PageFrame title="Overview">
      <section className="space-y-4">
        <h2 className="text-2xl">Quick actions</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-5">
          {may && <button className={card} onClick={() => pick()}>
            <Folder tone="blue"><CloudArrowUpIcon size={34} className="text-[#4F8FD0]" /></Folder><span className="mt-4 text-base font-medium">Import a file</span><span className="text-sm text-muted-foreground">PDF, Word, Excel or a picture</span>
          </button>}
          <button className={card} style={{ '--i': 1 } as React.CSSProperties} onClick={() => (inbox || !may ? router.push('/inbox') : next ? router.push(documentHref(next)) : pick())}>
            <Folder tone="teal"><span className="rounded-full border border-white/40 bg-white/15 px-3 py-1 text-xs text-white">Sign now</span></Folder><span className="mt-4 text-base font-medium">{inbox ? 'Sign requests' : 'Continue signing'}</span><span className="text-sm text-muted-foreground">{waiting}</span>
          </button>
          {may && <button className={card} style={{ '--i': 2 } as React.CSSProperties} onClick={send}>
            <Folder tone="blue"><PaperPlaneTiltIcon size={32} className="text-[#4F8FD0]" /></Folder><span className="mt-4 text-base font-medium">Send for signature</span><span className="text-sm text-muted-foreground">Choose a file, add people</span>
          </button>}
          <Link href="/signatures" className={card} style={{ '--i': 3 } as React.CSSProperties}>
            <Folder tone="orange" papers={<SignaturePaper />}><span className="rounded-full border border-[#7A2E12]/20 bg-white/70 px-3 py-1 text-xs text-[#5d210b]">{saved} saved</span></Folder><span className="mt-4 text-base font-medium">Your signature</span><span className="text-sm text-muted-foreground">Draw, type or upload</span>
          </Link>
        </div>
      </section>
      {!!recent?.items.length && (
        <section className="space-y-4">
          <div className="flex items-center justify-between"><h2 className="text-2xl">Recent</h2><Link href="/documents" className="flex items-center gap-1 rounded text-sm font-medium hover:underline">View all<ArrowUpRightIcon size={14} /></Link></div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-5">{recent.items.map((d, i) => <DocCard key={d.id} doc={d} index={i + 3} />)}</div>
        </section>
      )}
      <DocTable heading="Documents" />
    </PageFrame>
  );
}
