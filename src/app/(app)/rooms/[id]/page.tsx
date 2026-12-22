import { TeamRoom } from '@/components/room/room';
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <TeamRoom key={id} id={id} />; }
