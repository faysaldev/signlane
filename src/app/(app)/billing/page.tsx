'use client';
import { type BillingDto, type PaidPlan, paidPlan, PLAN_TITLES, type PlanName, type TeamDto } from '@/shared';
import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import useSWR, { mutate as refresh } from 'swr';
import { box, Confirm, LoadError, Loading, SelectField } from '@/components/app/parts';
import { PageFrame } from '@/components/app/shell';
import { money, PlanCards, type PlansDto } from '@/components/plans';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api, errorMessage, json } from '@/lib/api';
import { plural, shortDate } from '@/lib/format';

const paid = (p: PlanName): p is PaidPlan => (paidPlan.options as string[]).includes(p);
export default function BillingPage() {
  const [waiting, setWaiting] = useState(false), { data, error, mutate } = useSWR<BillingDto>('/billing', api, { refreshInterval: waiting ? 2000 : 0 }), plans = useSWR<PlansDto>('/plans', api), team = useSWR<TeamDto>('/team', api).data;
  const [choosing, setChoosing] = useState<PaidPlan | null>(null), [cancelling, setCancelling] = useState(false), [busy, setBusy] = useState(false);
  // Stripe confirms a payment to the server a moment after it sends the person back here.
  useEffect(() => { if (new URLSearchParams(location.search).has('paid')) { setWaiting(true); history.replaceState(window.history.state, '', '/billing'); } }, []);
  useEffect(() => { if (!waiting) return; const t = setTimeout(() => setWaiting(false), 60_000); if (data?.hasSubscription) { setWaiting(false); void refresh('/me'); toast('Payment received. Your plan is active.'); } return () => clearTimeout(t); }, [waiting, data?.hasSubscription]);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); await mutate(); void refresh('/me'); } catch (e) { toast.error(errorMessage(e)); } setBusy(false); };
  const p = data?.plan, max = p?.limits.documents, state = p && data && (p.status === 'trial' ? `Your free trial runs until ${shortDate(p.trialEndsAt!)}. Then you move to the Free plan, and nothing is deleted.` : data.cancelAt ? `Cancelled. You keep this plan until ${shortDate(data.cancelAt)}.` : p.status === 'past_due' ? 'Your last payment did not go through. Update your card to keep this plan.' : data.renewsAt ? `Renews on ${shortDate(data.renewsAt)}.` : p.name === 'FREE' ? 'You pay nothing.' : '');
  return (
    <PageFrame title="Plan and billing">
      {error && !data ? <LoadError error={error} retry={() => void mutate()} /> : !data || !p ? <Loading /> : <>
        {waiting && <p role="status" className="animate-enter rounded-2xl bg-[#EDF9D4] p-4 text-sm">We are confirming your payment. This takes a few seconds.</p>}
        <section className={box}><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-2xl">{PLAN_TITLES[p.name]}{p.status === 'trial' && ' trial'}</h2><p className="mt-1 max-w-lg text-sm text-muted-foreground">{state}</p></div>
          {data.hasSubscription && <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => void run(async () => { window.location.assign((await api<{ url: string }>('/billing/portal', json())).url); })}>Card and details<ArrowSquareOutIcon /></Button>{data.cancelAt ? <Button disabled={busy} onClick={() => void run(async () => { await api('/billing/resume', json()); toast('Your plan continues.'); })}>Keep my plan</Button> : <Button variant="ghost" onClick={() => setCancelling(true)}>Cancel plan</Button>}</div>}</div>
          <dl className="grid gap-4 sm:grid-cols-2"><div className="rounded-2xl bg-white p-4"><dt className="text-sm text-muted-foreground">Documents this month</dt><dd className="mt-1 text-lg font-medium">{p.sentThisMonth}{max ? ` of ${max}` : ''}</dd>{!!max && <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-segment"><div className="h-full origin-left rounded-full bg-primary" style={{ transform: `scaleX(${Math.min(1, p.sentThisMonth / max)})` }} /></div>}</div><div className="rounded-2xl bg-white p-4"><dt className="text-sm text-muted-foreground">People</dt><dd className="mt-1 text-lg font-medium">{team ? team.members.length : ''}{p.seats ? ` of ${plural(p.seats, 'seat')}` : ''}</dd></div></dl></section>
        <section className="space-y-4"><h2 className="text-2xl">Plans</h2>{!data.connected && <p className="rounded-2xl border bg-tile p-4 text-sm">Payments are not set up on this server yet, so plans cannot be bought. Add the Stripe keys to turn them on.</p>}
          {plans.error && !plans.data ? <LoadError error={plans.error} retry={() => void plans.mutate()} /> : !plans.data ? <Loading rows={2} /> : <PlanCards plans={plans.data} current={p.status === 'trial' ? undefined : p.name} action={(x, price) => (paid(x.name) && price ? <Button className="w-full" variant={x.name === 'BUSINESS' ? 'default' : 'outline'} disabled={busy} onClick={() => setChoosing(x.name as PaidPlan)}>{x.name === p.name && data.hasSubscription ? 'Change seats' : `Choose ${PLAN_TITLES[x.name]}`}</Button> : null)} />}</section>
        {data.invoices.length > 0 && <section className="space-y-4"><h2 className="text-2xl">Invoices</h2><ul className="space-y-2">{data.invoices.map((i) => <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-tile px-4 py-3 text-sm"><span><span className="block font-medium">{i.number ?? 'Invoice'}</span><span className="text-xs text-muted-foreground">{shortDate(i.date)} · {{ paid: 'Paid', open: 'Not paid yet', void: 'Cancelled', uncollectible: 'Not paid' }[i.status] ?? i.status}</span></span><span className="flex items-center gap-4"><span className="tabular-nums">{money(i.amount, i.currency)}</span>{i.url && <Button size="sm" variant="outline" asChild><a href={i.url} target="_blank" rel="noopener noreferrer" aria-label={`Open invoice ${i.number ?? ''}`}>Open<ArrowSquareOutIcon /></a></Button>}</span></li>)}</ul></section>}
        <Dialog open={!!choosing} onOpenChange={(o) => !o && !busy && setChoosing(null)}><DialogContent>{choosing && plans.data && <Choose plan={choosing} plans={plans.data} members={team?.members.length ?? 1} seats={p.seats} running={data.hasSubscription} busy={busy} go={(seats) => run(async () => { const { url } = await api<{ url: string | null }>('/billing/checkout', json({ plan: choosing, seats })); if (url) window.location.assign(url); else { setChoosing(null); toast('Your plan was changed.'); } })} />}</DialogContent></Dialog>
        <Confirm open={cancelling} onClose={() => setCancelling(false)} title="Cancel your plan?" text={`You keep it until ${data.renewsAt ? shortDate(data.renewsAt) : 'the end of the paid period'}. After that you move to the Free plan, and your documents stay.`} yes="Cancel plan" no="Keep my plan" act={async () => { await api('/billing/cancel', json()); await mutate(); void refresh('/me'); }} /></>}
    </PageFrame>
  );
}
function Choose({ plan, plans, members, seats: now, running, busy, go }: { plan: PaidPlan; plans: PlansDto; members: number; seats: number | null; running: boolean; busy: boolean; go: (seats: number) => Promise<void> }) {
  const max = plans.plans.find((p) => p.name === plan)!.limits.users ?? 50, price = plans.prices.find((p) => p.plan === plan)!, one = max === 1, least = Math.min(members, max);
  const [seats, setSeats] = useState(one ? 1 : Math.max(least, running && now ? Math.min(now, max) : least));
  return <><DialogTitle>{PLAN_TITLES[plan]}</DialogTitle><DialogDescription>{running ? 'The change starts now. Stripe works out the difference for the rest of this period and adds it to your next invoice.' : 'You enter your card on Stripe’s secure page. We never see it.'}</DialogDescription>
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void go(seats); }}>{one && members > 1 && <p className="text-sm text-destructive">This plan is for one person, and your team has {members}. Remove the others first.</p>}{!one && <SelectField label="Seats" value={seats} onChange={(e) => setSeats(Number(e.target.value))} hint={`Your team has ${plural(members, 'person', 'people')}`}>{Array.from({ length: max - least + 1 }, (_, i) => <option key={i} value={least + i}>{least + i}</option>)}</SelectField>}
      <p className="flex items-baseline justify-between rounded-2xl bg-tile p-4 text-sm"><span>Total per {price.interval}, before tax</span><span className="text-xl font-medium">{money(price.amount * seats, price.currency)}</span></p><Button type="submit" size="lg" className="w-full" disabled={busy || (one && members > 1)}>{busy ? 'One moment' : running ? 'Change plan' : 'Continue to payment'}</Button></form></>;
}
