/** Grey lines where the words will be, so people see at once that a page is coming. */
export const PageLines = () => <div aria-hidden className="absolute inset-0 flex animate-pulse flex-col gap-[2.4%] p-[10%]">{[45, 100, 96, 100, 70, 0, 100, 92, 98, 55].map((w, i) => <span key={i} className="h-[1.6%] shrink-0 rounded-full bg-[#e8e8e3]" style={{ width: `${w}%` }} />)}</div>;
/** The shape of the editor while the document is on its way. */
export const EditorSkeleton = () => (
  <div role="status" aria-label="Loading" className="flex h-full flex-col">
    <div className="flex items-center gap-3 border-b px-5 py-3.5"><span className="size-8 animate-pulse rounded-lg bg-segment" /><span className="h-5 w-48 animate-pulse rounded-full bg-segment" /><span className="ml-auto h-9 w-28 animate-pulse rounded-lg bg-segment" /></div>
    <div className="flex min-h-0 flex-1 flex-col-reverse lg:flex-row"><div className="flex shrink-0 gap-2 overflow-hidden border-t p-3 lg:w-48 lg:flex-col lg:border-r lg:border-t-0 lg:p-4">{Array.from({ length: 6 }, (_, i) => <span key={i} className="h-11 w-24 shrink-0 animate-pulse rounded-xl bg-segment lg:w-full" />)}</div><div className="flex flex-1 justify-center overflow-hidden bg-segment p-4"><div className="relative aspect-[1/1.414] w-full max-w-[820px] self-start paper bg-white shadow-soft"><PageLines /></div></div></div>
  </div>
);
