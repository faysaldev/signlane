import type { Metadata } from 'next';
import { SignScreen } from '@/components/sign/sign-screen';
import { EARLY_SCRIPT } from '@/lib/sign-early';
export const metadata: Metadata = { title: 'Review and sign', robots: { index: false }, referrer: 'no-referrer' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <><script dangerouslySetInnerHTML={{ __html: EARLY_SCRIPT }} /><SignScreen key={id} id={id} /></>; }
