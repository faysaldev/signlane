import type { Metadata } from 'next';
import { APP_NAME } from '@/shared';
import { Checker } from '@/components/verify';
export const metadata: Metadata = { title: 'Check a signed PDF', description: `Find out whether a PDF signed with ${APP_NAME} was changed after signing. The file stays on your device.` };
export default function Page() { return <Checker />; }
