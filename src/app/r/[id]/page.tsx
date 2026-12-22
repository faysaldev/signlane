import type { Metadata } from 'next';
import { GuestRoom } from '@/components/room/room';
export const metadata: Metadata = { title: 'Deal room', robots: { index: false }, referrer: 'no-referrer' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <GuestRoom key={id} id={id} />; }
