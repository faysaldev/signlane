import { APP_NAME, APP_TAGLINE, TRIAL_DAYS } from '@/shared';
import { BriefcaseIcon, CheckIcon, DevicesIcon, HandshakeIcon, HouseLineIcon, IdentificationCardIcon, LockKeyIcon, PaintBrushIcon, PaperPlaneTiltIcon, SealCheckIcon, SignatureIcon, StackIcon, UsersThreeIcon } from '@phosphor-icons/react/dist/ssr';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Folder, SignaturePaper } from '@/components/art/folder';
import { HeroDemo } from '@/components/landing/demo';
import { QuestionData, Questions } from '@/components/landing/page';
import { ProposalDemo } from '@/components/landing/proposal';
import { Reveal, Tagline } from '@/components/landing/reveal';
import { SiteFooter, SiteHeader } from '@/components/landing/site';
import { Button } from '@/components/ui/button';
import { BASICS } from '@/lib/faq';

export const metadata: Metadata = { title: { absolute: `${APP_NAME} | E-signatures and proposals` } };
const BENEFITS = [
  { icon: SignatureIcon, title: 'Sign once, reuse it', text: 'Draw, type or upload your signature. It is saved for the next document.' },
  { icon: PaperPlaneTiltIcon, title: 'Send it to everyone who signs', text: 'Ask people to sign together or one after another. They need no account, and we send the reminders.' },
  { icon: SealCheckIcon, title: 'Proof you can check', text: 'Each finished document has a certificate and a digital seal. Anyone can check whether a copy was changed.' },
  { icon: StackIcon, title: 'Fields land where you put them', text: 'Signatures stay in place on rotated pages and in files with mixed page sizes.' },
  { icon: UsersThreeIcon, title: 'Made for teams', text: 'Share templates, give each person a role, and send one document to hundreds of people from a spreadsheet.' },
  { icon: PaintBrushIcon, title: 'Your name on every page', text: 'Add your logo and colour, so the people who sign see your brand in the email and on the page.' },
  { icon: LockKeyIcon, title: 'Your original stays untouched', text: 'We check its fingerprint before we build the signed copy, so nothing changes unnoticed.' },
  { icon: DevicesIcon, title: 'Works on your phone', text: 'Open, sign and download from any modern browser. There is nothing to install.' },
];
const STEPS = [
  { tone: 'blue' as const, title: 'Upload your file', text: 'PDF, Word, Excel, PowerPoint or a picture, up to 50 MB.' },
  { tone: 'orange' as const, title: 'Place your signature', text: 'Add dates, text and checkboxes too.' },
  { tone: 'teal' as const, title: 'Download the signed copy', text: 'Your fields become part of the page.' },
];
const USES = [
  { icon: HouseLineIcon, id: 'property', title: 'Property', text: 'Leases, renewals and house rules, signed by every tenant in the order you choose.' },
  { icon: IdentificationCardIcon, id: 'hiring', title: 'Hiring', text: 'Offer letters and policies. Send one to each new person from a template.' },
  { icon: HandshakeIcon, id: 'sales', title: 'Sales', text: 'Proposals with a price table. Your client picks options, accepts and signs on one page.' },
  { icon: BriefcaseIcon, id: 'freelance', title: 'Freelance work', text: 'Service agreements and confidentiality agreements, ready to fill in and send.' },
];
const OFFERS = ['See when your client opens it and how long they spend on each page.', 'Answer your client’s questions on the same page.', 'Ask for a deposit after the signature, once you connect Stripe.'];
const SAFE = ['Files sit in private storage, and each download link stops working after five minutes.', 'Every step is recorded with its time and printed on the certificate.', 'Two factor login, and login with your face or fingerprint.'];
const cta = <Button asChild size="lg"><Link href="/signup">Sign your first PDF</Link></Button>;

export default function LandingPage() {
  return (
    <div className="overflow-x-clip bg-frame">
      <SiteHeader />
      <main id="main">
        <section className="mx-auto max-w-7xl px-4 pb-20 pt-16 text-center sm:pt-20">
          <div className="animate-enter"><h1 className="mx-auto max-w-[680px] bg-linear-to-r from-black to-[#555] bg-clip-text pb-3 text-4xl text-transparent sm:text-6xl">Sign PDFs without printing a page</h1></div>
          <p className="mx-auto mt-6 max-w-[560px] animate-enter stagger text-lg text-muted-foreground" style={{ '--i': 1 } as React.CSSProperties}>Sign a PDF yourself, send it to the people who need to sign, or win the work with a proposal. Your original file is never changed.</p>
          <div className="mt-8 animate-enter stagger" style={{ '--i': 2 } as React.CSSProperties}>{cta}<p className="mt-4 text-sm text-muted-foreground">{TRIAL_DAYS} days with every Business feature. No card needed.</p></div>
          <div className="mt-14 animate-enter stagger" style={{ '--i': 3 } as React.CSSProperties}><HeroDemo /><p className="mt-4 text-sm text-muted-foreground">An example workspace. The names and amounts are made up.</p></div>
        </section>
        <section className="rounded-panel bg-white py-24 mx-2 px-4">
          <div className="mx-auto max-w-6xl">
            <Reveal><h2 className="mx-auto max-w-[680px] text-center text-3xl sm:text-5xl">Paperwork that takes minutes, not a trip to the printer</h2></Reveal>
            <div className="mt-14 grid gap-4 sm:grid-cols-2">{BENEFITS.map((b, i) => <Reveal key={b.title} delay={(i % 2) * 0.07} className="rounded-card border bg-tile p-8"><b.icon size={30} /><h3 className="mt-5 text-xl">{b.title}</h3><p className="mt-2 text-muted-foreground">{b.text}</p></Reveal>)}</div>
          </div>
        </section>
        <section className="px-4 py-32"><Tagline text={APP_TAGLINE} /></section>
        <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-24">
          <Reveal><h2 className="text-center text-3xl sm:text-5xl">How it works</h2></Reveal>
          <ol className="mt-14 grid gap-4 md:grid-cols-3">{STEPS.map((s, i) => <li key={s.title}><Reveal delay={i * 0.07} className="group flex h-full flex-col items-center rounded-card bg-white p-8 text-center shadow-soft"><Folder tone={s.tone} papers={s.tone === 'orange' ? <SignaturePaper /> : undefined} /><h3 className="mt-6 text-xl">{i + 1}. {s.title}</h3><p className="mt-2 text-muted-foreground">{s.text}</p></Reveal></li>)}</ol>
        </section>
        <section id="proposals" className="mx-auto grid max-w-6xl scroll-mt-24 items-center gap-10 px-4 pb-24 md:grid-cols-2">
          <Reveal><h2 className="text-3xl text-balance sm:text-5xl">Proposals your client can say yes to</h2><p className="mt-5 max-w-md text-pretty text-muted-foreground">Write the offer, add a price table and send one link. Your client picks the options they want, sees the total and signs on the same page.</p>
            <ul className="mt-6 space-y-3">{OFFERS.map((t) => <li key={t} className="flex gap-3"><CheckIcon size={20} weight="bold" className="mt-0.5 shrink-0 text-good" />{t}</li>)}</ul></Reveal>
          <Reveal delay={0.07}><ProposalDemo /></Reveal>
        </section>
        <section id="uses" className="mx-2 rounded-panel bg-white px-4 py-24">
          <div className="mx-auto max-w-6xl"><Reveal><h2 className="mx-auto max-w-[680px] text-center text-3xl sm:text-5xl">For the papers you send every week</h2></Reveal>
            <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{USES.map((u, i) => <Reveal key={u.title} delay={i * 0.07} className="rounded-card border bg-tile p-6"><u.icon size={28} /><h3 className="mt-5 text-xl">{u.title}</h3><p className="mt-2 text-muted-foreground">{u.text}</p><Link href={`/use-cases#${u.id}`} className="mt-4 inline-block rounded-lg py-1 text-sm font-medium underline underline-offset-4">See how<span className="sr-only"> it works for {u.title.toLowerCase()}</span></Link></Reveal>)}</div></div>
        </section>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-24 md:grid-cols-2">
          <Reveal><h2 className="text-3xl text-balance sm:text-5xl">Your documents stay private</h2><p className="mt-5 max-w-md text-muted-foreground">Only you, the people you send them to, and the owner and admins of your team can open them.</p><Button asChild variant="outline" className="mt-8"><Link href="/security">How we keep documents safe</Link></Button></Reveal>
          <ul className="space-y-2">{SAFE.map((t) => <li key={t} className="flex gap-3 rounded-2xl bg-white p-6 shadow-soft"><CheckIcon size={20} weight="bold" className="mt-0.5 shrink-0 text-good" />{t}</li>)}</ul>
        </section>
        <section id="questions" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-24">
          <h2 className="text-center text-3xl sm:text-5xl">Questions</h2>
          <div className="mt-12"><Questions items={BASICS} /></div><QuestionData items={BASICS} />
          <p className="mt-8 text-center text-muted-foreground"><Link className="underline" href="/faq">See all questions</Link> or <Link className="underline" href="/contact">write to us</Link>.</p>
        </section>
        <section className="mx-2 rounded-panel bg-backdrop px-4 py-24 text-center"><Reveal><h2 className="mx-auto max-w-[680px] text-3xl sm:text-5xl">Have something to sign today?</h2><p className="mx-auto mt-5 max-w-md text-[#44453e]">Create an account, upload your PDF, and sign it or send it in minutes.</p><div className="mt-8">{cta}</div></Reveal></section>
      </main>
      <SiteFooter />
    </div>
  );
}
