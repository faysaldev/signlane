import type { Metadata } from 'next';
import { OutlookAddin } from '@/components/addin/outlook';
export const metadata: Metadata = { title: 'Outlook add-in', robots: { index: false } };
export default function Page() { return <OutlookAddin />; }
