'use client';
import { Crash } from '@/components/app/crash';
/** The side menu stays, so people can simply go somewhere else. */
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) { return <Crash error={error} retry={retry} home="/dashboard" />; }
