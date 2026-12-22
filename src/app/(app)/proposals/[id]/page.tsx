import { Suspense } from 'react';
import { ProposalScreen } from '@/components/proposal/screen';
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <Suspense><ProposalScreen key={id} id={id} /></Suspense>; }
