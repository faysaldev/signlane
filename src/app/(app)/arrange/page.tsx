import type { Metadata } from 'next';
import { ArrangeScreen } from '@/components/app/arrange-screen';
export const metadata: Metadata = { title: 'Arrange pages' };
export default function Page() { return <ArrangeScreen />; }
