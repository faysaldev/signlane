import type { Metadata } from 'next';
import { ClientScreen } from '@/components/proposal/client';
export const metadata: Metadata = { title: 'Proposal', robots: { index: false }, referrer: 'no-referrer' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <ClientScreen key={id} id={id} />; }
