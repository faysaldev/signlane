import type { Metadata } from 'next';
import { EmbedEditor, NotAllowed } from '@/components/embed';
import { allowedOrigin } from '@/lib/embed-server';
export const metadata: Metadata = { title: 'Edit', robots: { index: false }, referrer: 'no-referrer' };
export default async function Page({ params, searchParams }: PageProps<'/embed/envelope/[id]'>) {
  const { id } = await params, origin = await allowedOrigin(id, searchParams);
  return origin ? <EmbedEditor key={id} id={id} origin={origin} /> : <NotAllowed />;
}
