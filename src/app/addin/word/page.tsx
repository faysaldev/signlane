import type { Metadata } from 'next';
import { WordAddin } from '@/components/addin/word';
export const metadata: Metadata = { title: 'Word add-in', robots: { index: false } };
export default function Page() { return <WordAddin />; }
