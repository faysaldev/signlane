import { APP_NAME } from '@/shared';
import { cn } from 'cn';

/** A page corner with a pen stroke. Original artwork. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden>
      <circle cx="16" cy="16" r="16" fill="#B4EF49" />
      <path d="M10 8.5h8.2L23 13.3V22a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 9 22V9.5a1 1 0 0 1 1-1Z" fill="#122000" />
      <path d="M12 19.2c1.6-3.6 3-4.4 3.3-3.2.3 1.1-1.1 3.4.2 3.2 1.200-.2 1.500-1.700 2.300-1.600.7.1.3 1.200 2.200 1.100" fill="none" stroke="#B4EF49" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
export function Logo({ className }: { className?: string }) {
  return <span className={cn('flex items-center gap-2 text-lg font-medium tracking-tight', className)}><LogoMark />{APP_NAME}</span>;
}
