import type { Metadata } from 'next';
import { PublicForm } from '@/components/sign/public-form';
export const metadata: Metadata = { title: 'Form', robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; return <PublicForm slug={slug} />; }
