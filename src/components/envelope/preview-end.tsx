import { Button } from '@/components/ui/button';

export function PreviewEnd({ again, close }: { again: () => void; close: () => void }) {
  return <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center"><h2 className="text-2xl">That is the whole way</h2><p className="max-w-sm text-sm text-muted-foreground">After this step the person sees a thank you page and gets the final PDF by email once everyone is done.</p><div className="flex gap-2"><Button variant="outline" onClick={again}>Start again</Button><Button onClick={close}>Close preview</Button></div></div>;
}
