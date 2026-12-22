'use client';
import { type BrandDto, textOn } from '@/shared';
import { cn } from 'cn';
import { useEffect, useState } from 'react';
import { Logo, LogoMark } from '@/components/logo';
import { cachedBlobUrl } from '@/lib/api';

/** Uses the sender's colour on this page, also inside dialogs. */
export function useBrandColor(brand: BrandDto | null | undefined) {
  const color = brand?.color;
  useEffect(() => {
    if (!color) return;
    const root = document.documentElement.style, ink = textOn(color);
    root.setProperty('--primary', color); root.setProperty('--primary-foreground', ink);
    root.setProperty('--ring', ink === '#FFFFFF' ? color : '#0f0f0f'); // a pale colour would not be visible as an outline
    return () => { for (const k of ['--primary', '--primary-foreground', '--ring']) root.removeProperty(k); };
  }, [color]);
}
export function BrandLogo({ brand, small, className }: { brand: BrandDto | null | undefined; small?: boolean; className?: string }) {
  const [src, setSrc] = useState<string>(), url = brand?.logoUrl;
  useEffect(() => { if (!url) return setSrc(undefined); let on = true; cachedBlobUrl(`brand:${url.split('?')[0]}`, () => url).then((u) => on && setSrc(u), () => {}); return () => { on = false; }; }, [url]);
  if (src) return <img src={src} alt={brand!.name || 'Sender logo'} className={cn('max-w-40 object-contain', small ? 'h-9' : 'h-12', className)} />;
  if (brand?.name && !url) return <span className={cn('max-w-48 truncate text-lg font-medium', small && 'max-sm:hidden', className)}>{brand.name}</span>;
  return small ? <LogoMark className={cn('size-9 shrink-0', className)} /> : <Logo className={className} />;
}
