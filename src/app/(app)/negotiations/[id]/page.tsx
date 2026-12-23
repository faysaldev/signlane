import { TeamNegotiation } from '@/components/negotiation/negotiation';
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <TeamNegotiation key={id} id={id} />; }
