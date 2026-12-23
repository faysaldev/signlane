import { cn } from 'cn';
import { type ReactNode, useId } from 'react';

const TONES = {
  teal: { back: '#2B3B39', top: '#8CA5A3', bottom: '#3A4F4D', shadow: 'rgb(43 59 57 / .35)' },
  blue: { back: '#B9D6F5', top: '#EAF3FD', bottom: '#CFE3F9', shadow: 'rgb(110 160 215 / .35)' },
  orange: { back: '#F0A27C', top: '#FBB18B', bottom: '#FD7F4C', shadow: 'rgb(240 120 70 / .38)' },
} as const;

/** Folder with papers standing in it. Papers rise when a parent with class "group" is hovered. */
export function Folder({ tone, children, papers, className, small }: { tone: keyof typeof TONES; children?: ReactNode; papers?: ReactNode; className?: string; /** Two thirds of the size on a phone. */ small?: boolean }) {
  const id = useId(), t = TONES[tone];
  return (
    <div className={cn('relative h-36 w-48', small && 'max-sm:-mx-8 max-sm:-mb-12 max-sm:origin-top max-sm:scale-[.67]', className)} aria-hidden>
      <svg viewBox="0 0 192 144" className="absolute inset-0 size-full"><path d="M8 34a10 10 0 0 1 10-10h40c5 0 7 3 10 6l4 4h102a10 10 0 0 1 10 10v80H8Z" fill={t.back} /></svg>
      <div className="absolute inset-x-0 top-0 h-24 transition-transform duration-500 ease-enter group-hover:-translate-y-2 group-focus-visible:-translate-y-2 motion-reduce:transform-none">{papers ?? <><Paper className="left-8 -rotate-6" /><Paper className="right-8 top-3 rotate-6" /></>}</div>
      <svg viewBox="0 0 192 144" className="absolute inset-0 size-full overflow-visible" style={{ filter: `drop-shadow(0 12px 14px ${t.shadow})` }}>
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop stopColor={t.top} /><stop offset="1" stopColor={t.bottom} /></linearGradient></defs>
        <path d="M0 70a10 10 0 0 1 10-10h96c7 0 10 3 14 7l3 3c3 3 6 4 10 4h49a10 10 0 0 1 10 10v48a12 12 0 0 1-12 12H12a12 12 0 0 1-12-12Z" fill={`url(#${id})`} fillOpacity=".95" stroke="#fff" strokeOpacity=".35" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex h-20 items-center justify-center">{children}</div>
    </div>
  );
}
export function Paper({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <div className={cn('absolute top-2 h-24 w-20 rounded-md bg-white p-2 shadow-soft', className)}>
      {children ?? <div className="space-y-1.5">{[70, 100, 85, 95, 60].map((w, i) => <div key={i} className="h-1 rounded-full bg-[#DADAD6]" style={{ width: `${w}%` }} />)}</div>}
    </div>
  );
}
export function SignaturePaper() {
  return <><Paper className="left-6 -rotate-6 bg-[#FFF6F1]" /><Paper className="right-5 top-4 rotate-6" /><Paper className="left-11 top-0 flex h-20 w-24 rotate-2 items-start justify-center pt-3"><span className="font-script text-3xl text-[#7A2E12]">Sign</span></Paper></>;
}
