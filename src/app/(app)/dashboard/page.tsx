'use client';
import { ArrowUpRightIcon, CloudArrowUpIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DocCard } from '@/components/app/doc-card';
import { DocTable } from '@/components/app/doc-table';
import { PageFrame } from '@/components/app/shell';
import { FirstSteps, useStartReady } from '@/components/app/start';
import { useCan } from '@/components/app/parts';
import { useSendNew, useUpload } from '@/components/app/upload';
import { Folder, SignaturePaper } from '@/components/art/folder';
import { documentHref } from '@/components/status';
import { useDocuments, useInbox, useMe, useSignatures } from '@/lib/hooks';

const card = 'group stagger animate-enter flex flex-col items-center rounded-card border bg-tile px-2 pb-4 pt-3 text-center sm:px-4 sm:pb-5 sm:pt-5 transition-[translate,box-shadow,border-color] duration-200 ease-enter hover:-translate-y-1 hover:border-panel hover:shadow-lift focus-visible:shadow-lift';
/** The shape of what comes: a row of cards and the list under it. */
const Skeleton = () => <div role="status" aria-label="Loading" className="space-y-8"><div className="space-y-4"><div className="h-8 w-28 animate-pulse rounded-full bg-tile" /><div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-5">{[0, 1, 2, 3].map((i) => <div key={i} className="h-48 animate-pulse rounded-card bg-tile max-sm:not-first:hidden" />)}</div></div><div className="space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-tile" />)}</div></div>;
const grid = 'grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 xl:gap-5';
export default function DashboardPage() {
  const { data: me } = useMe(), router = useRouter(), { pick } = useUpload(), send = useSendNew(), may = useCan('send');
  const inbox = useInbox().data?.items.length ?? 0;
  const { data: recent, error: failed } = useDocuments({ pageSize: 4 });
  const draft = useDocuments({ status: 'DRAFT', pageSize: 1 }).data;
  const saved = useSignatures().data?.items.length ?? 0;
  const next = draft?.items[0], known = useStartReady();
  const waiting = inbox ? `${inbox} waiting for you` : draft ? (draft.total === 0 ? 'Nothing is waiting for you' : draft.total === 1 ? '1 draft to finish' : `${draft.total} drafts to finish`) : '\u00a0';
  const idle = !inbox && draft?.total === 0; // nothing to go on with, so the card starts something new
  return (
    <PageFrame title="Overview">
      <section className="space-y-4">
        <h2 className="text-2xl">Quick actions</h2>
        {!me ? <div aria-hidden className={grid}>{[0, 1, 2, 3].map((i) => <div key={i} className="h-48 rounded-card border bg-tile sm:h-58" />)}</div> : <div className={grid}>
          {may && <button className={card} onClick={() => pick()}>
            <Folder small tone="blue"><CloudArrowUpIcon size={34} className="text-[#4F8FD0]" /></Folder><span className="mt-3 text-sm font-medium sm:mt-4 sm:text-base">Import a file</span><span className="text-xs text-muted-foreground sm:text-sm">PDF, Word, Excel or a picture</span>
          </button>}
          <button className={card} style={{ '--i': 1 } as React.CSSProperties} onClick={() => (inbox || !may ? router.push('/inbox') : next ? router.push(documentHref(next)) : pick())}>
            <Folder small tone="teal"><span aria-hidden className="rounded-full border border-white/40 bg-white/15 px-3 py-1 text-xs text-white">Sign now</span></Folder><span className="mt-3 text-sm font-medium sm:mt-4 sm:text-base">{inbox || !may ? 'Sign requests' : idle ? 'Start signing' : 'Continue signing'}</span><span className="text-xs text-muted-foreground sm:text-sm">{idle && may ? 'Choose a file and sign it yourself' : waiting}</span>
          </button>
          {may && <button className={card} style={{ '--i': 2 } as React.CSSProperties} onClick={send}>
            <Folder small tone="blue"><PaperPlaneTiltIcon size={32} className="text-[#4F8FD0]" /></Folder><span className="mt-3 text-sm font-medium sm:mt-4 sm:text-base">Send for signature</span><span className="text-xs text-muted-foreground sm:text-sm">Choose a file, add people</span>
          </button>}
          <Link href="/signatures" className={card} style={{ '--i': 3 } as React.CSSProperties}>
            <Folder small tone="orange" papers={<SignaturePaper />}><span className="rounded-full border border-[#7A2E12]/20 bg-white/70 px-3 py-1 text-xs text-[#5d210b]">{saved} saved</span></Folder><span className="mt-3 text-sm font-medium sm:mt-4 sm:text-base">Your signature</span><span className="text-xs text-muted-foreground sm:text-sm">Draw, type or upload</span>
          </Link>
        </div>}
      </section>
      {(!recent && !failed) || !known ? <Skeleton /> : <>
      <FirstSteps />
      {!!recent?.items.length && (
        <section className="space-y-4">
          <div className="flex items-center justify-between"><h2 className="text-2xl">Recent</h2><Link href="/documents" className="flex items-center gap-1 rounded text-sm font-medium hover:underline">View all<ArrowUpRightIcon size={14} /></Link></div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-5">{recent.items.map((d, i) => <DocCard key={d.id} doc={d} index={i + 3} />)}</div>
        </section>
      )}
      <DocTable heading="Documents" /></>}
    </PageFrame>
  );
}
