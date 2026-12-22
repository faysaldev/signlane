import type { Metadata } from 'next';
import { Folder } from '@/components/art/folder';
import { Logo } from '@/components/logo';
export const metadata: Metadata = { title: 'You are offline', robots: { index: false } };
export default function Page() { return <main id="main" className="flex min-h-dvh flex-col items-center gap-10 bg-frame p-4 pt-8"><Logo /><div className="my-auto flex w-full max-w-lg flex-col items-center gap-5 rounded-panel bg-white px-6 py-12 text-center shadow-soft sm:px-12"><Folder tone="blue" /><h1 className="text-3xl">You are offline</h1><p className="text-muted-foreground">Documents are not kept on this device. Connect to the internet and open the app again.</p></div></main>; }
