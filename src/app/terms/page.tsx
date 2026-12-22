import type { Metadata } from 'next';
import { Legal } from '@/components/landing/legal';
export const metadata: Metadata = { title: 'Terms', robots: { index: false } };
export default function Page() { return <Legal title="Terms"><p>The terms of service have not been written yet. They must be added before this service opens to the public.</p></Legal>; }
