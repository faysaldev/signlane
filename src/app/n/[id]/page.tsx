import type { Metadata } from 'next';
import { GuestNegotiation } from '@/components/negotiation/negotiation';
export const metadata: Metadata = { title: 'Agreement', robots: { index: false }, referrer: 'no-referrer' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <GuestNegotiation key={id} id={id} />; }
