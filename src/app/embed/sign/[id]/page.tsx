import type { Metadata } from 'next';
import { NotAllowed } from '@/components/embed';
import { SignScreen } from '@/components/sign/sign-screen';
import { allowedOrigin } from '@/lib/embed-server';
export const metadata: Metadata = { title: 'Review and sign', robots: { index: false }, referrer: 'no-referrer' };
export default async function Page({ params, searchParams }: PageProps<'/embed/sign/[id]'>) {
  const { id } = await params, origin = await allowedOrigin(id, searchParams);
  return origin ? <SignScreen key={id} id={id} origin={origin} /> : <NotAllowed />;
}
