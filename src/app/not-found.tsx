import { APP_NAME } from '@/shared';
import Link from 'next/link';
import { Folder } from '@/components/art/folder';
import { SmallLinks } from '@/components/landing/site';
import { Button } from '@/components/ui/button';
export default function NotFound() {
  return (
    <main id="main" className="group flex min-h-dvh flex-col items-center justify-center gap-6 p-6 text-center">
      <title>{`Page not found | ${APP_NAME}`}</title>
      <Folder tone="blue" />
      <h1 className="text-3xl">This page is not in the folder</h1>
      <p className="max-w-md text-muted-foreground">The link may be old, or the page may have moved.</p>
      <Button asChild><Link href="/">Go to the start page</Link></Button>
      <SmallLinks />
    </main>
  );
}
