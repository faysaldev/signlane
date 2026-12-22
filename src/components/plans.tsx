'use client';
import { type Feature, FEATURE_TEXT, PLAN_TITLES, type PlanLimits, type PlanName, type PriceDto } from '@/shared';
import { CheckIcon } from '@phosphor-icons/react';
import { cn } from 'cn';
import type { ReactNode } from 'react';
import { plural } from '@/lib/format';

export interface PlansDto { connected: boolean; prices: PriceDto[]; plans: { name: PlanName; limits: PlanLimits }[] }
export const money = (amount: number, currency: string) => { const f = new Intl.NumberFormat('en', { style: 'currency', currency }), digits = f.resolvedOptions().maximumFractionDigits ?? 2, v = amount / 10 ** digits; return Number.isInteger(v) ? new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 0 }).format(v) : f.format(v); };
const ABOUT: Record<PlanName, string> = { FREE: 'For signing now and then', PERSONAL: 'For one person who sends often', STANDARD: 'For teams that share templates', BUSINESS: 'For sending in volume', ENTERPRISE: 'For large organisations' };
const lines = (l: PlanLimits) => [l.users === null ? 'Unlimited people' : l.users === 1 ? '1 person' : `Up to ${l.users} people`, l.documents === null ? 'Unlimited documents' : `${plural(l.documents, 'document')} a month`, l.templates === null ? 'Unlimited templates' : plural(l.templates, 'template'), ...(l.ai ? [`${l.ai.toLocaleString('en')} AI requests a month`] : [])];
/** Plans side by side. Each one lists only what it adds to the plan before it. */
export function PlanCards({ plans, action, current }: { plans: PlansDto; current?: PlanName; action: (p: PlansDto['plans'][number], price: PriceDto | undefined) => ReactNode }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{plans.plans.map((p, i) => {
      const price = plans.prices.find((x) => x.plan === p.name), before = plans.plans[i - 1], on = (l: PlanLimits) => (Object.keys(FEATURE_TEXT) as Feature[]).filter((f) => l[f]), added = on(p.limits).filter((f) => !before?.limits[f]);
      return (
        <li key={p.name} style={{ '--i': i } as React.CSSProperties} className={cn('stagger flex animate-enter flex-col rounded-card border bg-white p-5', p.name === 'BUSINESS' && 'border-ring shadow-lift')}>
          <div className="flex min-h-6 items-center justify-between gap-2"><h2 className="text-lg">{PLAN_TITLES[p.name]}</h2>{current === p.name && <span className="rounded-full bg-[#EDF9D4] px-2.5 py-1 text-xs font-medium">Your plan</span>}</div>
          <p className="mt-1 min-h-10 text-sm text-muted-foreground">{ABOUT[p.name]}</p>
          <p className="mt-4 min-h-14"><span className="text-2xl font-medium">{price ? money(price.amount, price.currency) : p.name === 'FREE' ? 'No cost' : p.name === 'ENTERPRISE' ? 'On request' : 'Price to follow'}</span>{price && <span className="block text-xs text-muted-foreground">per {p.limits.users === 1 ? price.interval : `person, per ${price.interval}`}</span>}</p>
          <div className="mb-5 mt-3 min-h-10">{action(p, price)}</div>
          <ul className="space-y-2.5 text-sm">{[...lines(p.limits), ...(before && added.length && on(before.limits).length ? [`Everything in ${PLAN_TITLES[before.name]}`] : []), ...added.map((f) => FEATURE_TEXT[f]), ...(!added.length && i > 0 ? [`Everything in ${PLAN_TITLES[before!.name]}`] : [])].map((t) => <li key={t} className="flex gap-2"><CheckIcon size={16} weight="bold" className="mt-0.5 shrink-0 text-[#4d7510]" />{t}</li>)}</ul>
        </li>);
    })}</ul>
  );
}
