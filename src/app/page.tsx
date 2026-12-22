import { CaretDownIcon, DevicesIcon, LockKeyIcon, PaintBrushIcon, PaperPlaneTiltIcon, SealCheckIcon, SignatureIcon, StackIcon, UsersThreeIcon } from '@phosphor-icons/react/dist/ssr';
import Link from 'next/link';
import { Folder, SignaturePaper } from '@/components/art/folder';
import { HeroDemo } from '@/components/landing/demo';
import { Reveal, Tagline } from '@/components/landing/reveal';
import { SiteFooter, SiteHeader } from '@/components/landing/site';
import { Button } from '@/components/ui/button';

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
const FAQ = [
  ['Which files can I sign?', 'PDF, Word, Excel, PowerPoint, JPEG and PNG files of up to 50 MB and 500 pages. We turn them into a PDF. Files that need a password have to be unlocked first.'],
  ['Does signing change my original file?', 'No. The original is stored as you uploaded it. Your signature goes into a separate copy, and you can download both.'],
  ['Can I send a document to someone else to sign?', 'Yes. Add their names and emails, mark where each person signs, and send. You choose the order, and you can follow every step.'],
  ['Do the people I send to need an account?', 'No. They open a private link from their email and sign in the browser, on a computer or a phone.'],
  ['How can I tell that a signed PDF was not changed?', 'Use our free check page. It compares the fingerprint of your file with the one we recorded when the document was completed.'],
  ['Who can see my documents?', 'You, the people you send them to, and in a team its owner and admins. Files sit in private storage, and each download link stops working after five minutes.'],
  ['Can I use my real signature?', 'Yes. Draw it with a finger or mouse, or upload a photo of it on white paper. We remove the background.'],
  ['How do I protect my account?', 'Turn on two factor login in settings. You will need a code from your phone as well as your password.'],
  ['Can I delete my documents?', 'Documents you sign yourself can be deleted at any time, including the signed copy. Documents you sent to others are kept, because they are a record for everyone who signed.'],
];
const cta = <Button asChild size="lg"><Link href="/signup">Sign your first PDF</Link></Button>;

export default function LandingPage() {
  return (
    <div className="overflow-x-clip bg-frame">
      <SiteHeader />
      <main id="main">
        <section className="mx-auto max-w-7xl px-4 pb-20 pt-16 text-center sm:pt-20">
          <div className="animate-enter"><h1 className="mx-auto max-w-[680px] bg-linear-to-r from-black to-[#555] bg-clip-text pb-3 text-4xl text-transparent sm:text-6xl">Sign PDFs without printing a page</h1></div>
          <p className="mx-auto mt-6 max-w-[560px] animate-enter stagger text-lg text-muted-foreground" style={{ '--i': 1 } as React.CSSProperties}>Sign a PDF yourself or send it to the people who need to sign. Your original file is never changed.</p>
          <div className="mt-8 animate-enter stagger" style={{ '--i': 2 } as React.CSSProperties}>{cta}</div>
          <div className="mt-14 animate-enter stagger" style={{ '--i': 3 } as React.CSSProperties}><HeroDemo /></div>
        </section>
        <section className="rounded-panel bg-white py-24 mx-2 px-4">
          <div className="mx-auto max-w-6xl">
            <Reveal><h2 className="mx-auto max-w-[680px] text-center text-3xl sm:text-5xl">Paperwork that takes minutes, not a trip to the printer</h2></Reveal>
            <div className="mt-14 grid gap-4 sm:grid-cols-2">{BENEFITS.map((b, i) => <Reveal key={b.title} delay={(i % 2) * 0.07} className="rounded-card border bg-tile p-8"><b.icon size={30} /><h3 className="mt-5 text-xl">{b.title}</h3><p className="mt-2 text-muted-foreground">{b.text}</p></Reveal>)}</div>
          </div>
        </section>
        <section className="px-4 py-32"><Tagline text="Read it, sign it, file it away. The whole job done before your coffee gets cold." /></section>
        <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-24">
          <Reveal><h2 className="text-center text-3xl sm:text-5xl">How it works</h2></Reveal>
          <ol className="mt-14 grid gap-4 md:grid-cols-3">{STEPS.map((s, i) => <li key={s.title}><Reveal delay={i * 0.07} className="group flex h-full flex-col items-center rounded-card bg-white p-8 text-center shadow-soft"><Folder tone={s.tone} papers={s.tone === 'orange' ? <SignaturePaper /> : undefined} /><h3 className="mt-6 text-xl">{i + 1}. {s.title}</h3><p className="mt-2 text-muted-foreground">{s.text}</p></Reveal></li>)}</ol>
        </section>
        <section id="questions" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-24">
          <h2 className="text-center text-3xl sm:text-5xl">Questions</h2>
          <div className="mt-12 space-y-2">{FAQ.map(([q, a]) => <details key={q} className="group rounded-2xl bg-white px-6 shadow-soft"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-5 font-medium">{q}<CaretDownIcon className="shrink-0 transition-transform duration-300 ease-enter group-open:rotate-180" /></summary><p className="pb-5 text-muted-foreground">{a}</p></details>)}</div>
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }) }} />
        </section>
        <section className="mx-2 rounded-panel bg-backdrop px-4 py-24 text-center"><Reveal><h2 className="mx-auto max-w-[680px] text-3xl sm:text-5xl">Have something to sign today?</h2><p className="mx-auto mt-5 max-w-md text-[#44453e]">Create an account, upload your PDF, and sign it or send it in minutes.</p><div className="mt-8">{cta}</div></Reveal></section>
      </main>
      <SiteFooter />
    </div>
  );
}
