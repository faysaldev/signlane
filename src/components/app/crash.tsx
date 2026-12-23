'use client';
import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import { useEffect } from 'react';
import { Folder } from '@/components/art/folder';
import { Button } from '@/components/ui/button';

/** Shown instead of a screen that broke. Everything around it keeps working. */
export function Crash({ error, retry, home = '/' }: { error: Error & { digest?: string }; retry: () => void; home?: string }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <section aria-label="Something went wrong" className="group flex h-full min-h-96 animate-enter flex-col items-center justify-center gap-6 p-6 text-center">
      <title>Something went wrong</title>
      <Folder tone="orange" />
      <h1 className="text-3xl">This page stopped working</h1>
      <p role="alert" className="max-w-md text-muted-foreground">Your saved work is safe. Try again, and if it keeps happening, go back and open the page once more.</p>
      <div className="flex flex-wrap justify-center gap-2"><Button onClick={retry}><ArrowClockwiseIcon />Try again</Button><Button asChild variant="outline"><a href={home}>{home === '/dashboard' ? 'Back to overview' : 'Go to the start page'}</a></Button></div>
      {error.digest && <p className="text-xs text-muted-foreground">Error code {error.digest}</p>}
    </section>
  );
}
