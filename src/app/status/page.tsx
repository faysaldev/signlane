import type { Metadata } from 'next';
import Link from 'next/link';
import { SitePage } from '@/components/landing/page';
import { Status } from '@/components/landing/status';

export const metadata: Metadata = { title: 'Service status', description: 'Whether the website and the app answer right now, checked from your browser.' };
export default function StatusPage() {
  return (
    <SitePage title="Is everything working?" current="/status" intro="This page checks from your browser, right now and again every half minute.">
      <div className="mx-auto max-w-2xl px-4"><Status /><p className="mt-8 text-center text-muted-foreground">We do not keep a public history yet. If something fails for you while this page says it works, <Link className="underline" href="/contact">tell us what you see</Link>.</p></div>
    </SitePage>
  );
}
