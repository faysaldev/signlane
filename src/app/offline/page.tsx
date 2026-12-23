import type { Metadata } from 'next';
import { Offline } from '@/components/sign/waiting';
export const metadata: Metadata = { title: 'You are offline', robots: { index: false } };
export default function Page() { return <Offline />; }
