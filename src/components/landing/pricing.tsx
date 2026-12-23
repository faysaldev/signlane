'use client';
import Link from 'next/link';
import useSWR from 'swr';
import { PlanCards, type PlansDto } from '@/components/plans';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
/** Prices come from Stripe. The page brings the last known ones, and this asks once more in the background. */
export function Pricing({ start }: { start: PlansDto }) {
  const { data } = useSWR<PlansDto>('/plans', api, { revalidateOnFocus: false, fallbackData: start });
  return <PlanCards plans={data ?? start} action={(p) => p.name === 'ENTERPRISE' ? <Button asChild className="w-full" variant="outline"><Link href="/contact">Write to us</Link></Button> : <Button asChild className="w-full" variant={p.name === 'BUSINESS' ? 'default' : 'outline'}><Link href="/signup">{p.name === 'FREE' ? 'Create an account' : 'Start free trial'}</Link></Button>} />;
}
