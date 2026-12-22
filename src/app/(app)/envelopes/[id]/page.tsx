import { EnvelopeScreen } from '@/components/envelope/screen';
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <EnvelopeScreen key={id} id={id} />; }
