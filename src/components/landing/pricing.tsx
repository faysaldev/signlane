'use client';
import Link from 'next/link';
import useSWR from 'swr';
import { PlanCards, type PlansDto } from '@/components/plans';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';
/** Prices come from Stripe, so this page can never show an old one. */
export function Pricing() {
  const { data, error, mutate } = useSWR<PlansDto>('/plans', api, { revalidateOnFocus: false });
  if (error && !data) return <div role="alert" className="rounded-card bg-white p-10 text-center"><p>{errorMessage(error)}</p><Button variant="outline" className="mt-4" onClick={() => void mutate()}>Try again</Button></div>;
  if (!data) return <div role="status" aria-label="Loading plans" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-96 animate-pulse rounded-card bg-white" />)}</div>;
  return <PlanCards plans={data} action={(p) => p.name !== 'ENTERPRISE' && <Button asChild className="w-full" variant={p.name === 'BUSINESS' ? 'default' : 'outline'}><Link href="/signup">{p.name === 'FREE' ? 'Create an account' : 'Start free trial'}</Link></Button>} />;
}
