import { DEFAULT_PLANS, planName, TRIAL_DAYS } from '@/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { QuestionData, Questions, SitePage } from '@/components/landing/page';
import { Pricing } from '@/components/landing/pricing';
import type { PlansDto } from '@/components/plans';
import { PLANS } from '@/lib/faq';
import { API } from '@/lib/site';

export const metadata: Metadata = { title: 'Pricing', description: `Plans for signing and sending documents. Try every Business feature for ${TRIAL_DAYS} days without a card.` };
const building = process.env.NEXT_PHASE === 'phase-production-build';
/**
 * The plans are part of the page, so it never depends on the backend answering at that moment. If a refresh fails, visitors
 * keep the last good page. The build often has no backend, so there it falls back to the standard plans without prices.
 */
async function plans(): Promise<PlansDto> {
  try {
    const r = await fetch(`${API}/api/plans`, { next: { revalidate: building ? 1 : 60 }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`The backend answered ${r.status}`);
    return (await r.json()) as PlansDto;
  } catch (e) { if (!building) throw e; return { connected: false, prices: [], plans: planName.options.map((name) => ({ name, limits: DEFAULT_PLANS[name] })) }; }
}
export const revalidate = 60;
export default async function PricingPage() {
  return (
    <SitePage title="Start free, pay when your team grows" current="/pricing" intro={`Try every Business feature for ${TRIAL_DAYS} days. No card needed.`}>
      <section aria-label="Plans" className="mx-auto max-w-7xl px-4 pb-20"><Pricing start={await plans()} /></section>
      <section className="mx-auto max-w-3xl px-4"><h2 className="mb-12 text-center text-3xl sm:text-5xl">Questions</h2><Questions items={PLANS} /><p className="mt-8 text-center text-muted-foreground">Something else? <Link className="underline" href="/contact">Write to us</Link>.</p><QuestionData items={PLANS} /></section>
    </SitePage>
  );
}
