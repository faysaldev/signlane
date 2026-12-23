'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Folder } from '@/components/art/folder';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';
export function CheckInbox({ email }: { email: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <Folder tone="blue" />
      <h1 className="text-3xl">Check your inbox</h1>
      <p className="text-muted-foreground">We sent a link to <strong className="font-medium text-foreground">{email}</strong>. Open it to confirm your address. If you do not see it, look in your spam folder.</p>
      <Button variant="outline" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await api('/auth/resend-verification', { method: 'POST', body: { email } }); toast('We sent a new link.'); } catch (e) { toast.error(errorMessage(e)); }
        setBusy(false);
      }}>Send it again</Button>
    </div>
  );
}
