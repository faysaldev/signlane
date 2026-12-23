import { APP_NAME } from '@/shared';
import { cn } from 'cn';

/** The Seal on lime, for compact headers and collapsed navigation. */
export function LogoMark({ className }: { className?: string }) {
  return <img src="/brand/seal.svg" width={32} height={32} alt={APP_NAME} className={cn('size-8 shrink-0', className)} />;
}

export function Logo({ className }: { className?: string }) {
  const shape = cn('h-8 w-auto max-w-full object-contain', className);
  return <><img src="/brand/signlane.svg" width={165} height={32} alt={APP_NAME} className={cn(shape, 'dark:hidden')} /><img src="/brand/signlane-dark.svg" width={165} height={32} alt={APP_NAME} loading="lazy" className={cn(shape, 'hidden dark:block')} /></>;
}
