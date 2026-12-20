import {
  Activity, ArrowRight, Bell, CheckCircle2, Clock, Lock, Mail, MapPin, MessageCircle, Phone, Receipt, Shield, UserCheck,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Chip, ServiceIcon } from "@/components/shared/bits";
import { ContactForm } from "@/components/site/contact-form";
import { ServicesExplorer } from "@/components/site/services-explorer";
import { Button } from "@/components/ui/button";
import { CLIENTS, FAQ, INDUSTRIES, LEADERS, SITE, STATS, STEPS, WHY } from "@/content/site";
import { initials } from "@/lib/format";
import { publicCategories, publicServices, siteConfig } from "@/lib/server-api";

export async function generateMetadata(): Promise<Metadata> {
  const { firm_name } = await siteConfig();
  return { title: { absolute: `${firm_name} – ${SITE.tagline}` }, description: SITE.heroText };
}

const WHY_ICONS = { "user-check": UserCheck, shield: Shield, lock: Lock, receipt: Receipt, activity: Activity, bell: Bell } as const;

export default async function HomePage() {
  const [cfg, services, categories] = await Promise.all([siteConfig(), publicServices(), publicCategories()]);
  const popular = ["GST-REG", "ITR", "PVT-REG", "TM-REG"].map((c) => services.find((s) => s.code === c)).filter(Boolean);

  return (
    <>
      {/* ------------------------------------------------------------ hero */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_80%_10%,var(--secondary),transparent_70%)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-24">
          <div>
            <Chip tone="info" className="px-3 py-1">{SITE.tagline}</Chip>
            <h1 className="mt-5 text-4xl leading-[1.1] font-semibold tracking-tight sm:text-5xl lg:text-[3.4rem]">{SITE.heroTitle}</h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">{SITE.heroText}</p>
            <form action="/services" className="mt-8 flex max-w-xl gap-2 rounded-full border bg-card p-1.5 shadow-sm">
              <input name="q" placeholder="What do you need? e.g. GST registration" aria-label="Search services"
                className="min-w-0 flex-1 bg-transparent px-4 text-base outline-none" />
              <Button type="submit" className="h-11 rounded-full px-5">Find service</Button>
            </form>
            <div className="mt-5 flex flex-wrap gap-2 text-sm">
              <span className="text-muted-foreground">Popular:</span>
              {popular.map((s) => <Link key={s!.id} href={`/services/${s!.slug}`} className="rounded-full bg-muted px-3 py-0.5 hover:bg-secondary">{s!.name}</Link>)}
            </div>
          </div>
          <HeroVisual />
        </div>
      </section>

      {/* ------------------------------------------------------------ stats */}
      <section className="border-y bg-card">
        <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-10 sm:px-6 md:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.label} className="text-center">
              <dt className="sr-only">{s.label}</dt>
              <dd className="text-3xl font-semibold text-primary tabular sm:text-4xl">{s.value}</dd>
              <dd className="mt-1 text-sm text-muted-foreground">{s.label}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ------------------------------------------------------------ services */}
      <Section id="services" eyebrow="Services" title="Everything your business needs to stay compliant"
        text="Fixed fees where we can, clear estimates where we can't — and a qualified expert on every request.">
        <ServicesExplorer services={services} categories={categories} limit={9} showSearch={false} />
      </Section>

      {/* ------------------------------------------------------------ how it works */}
      <section className="bg-[var(--brand-strong)] text-white">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <p className="text-sm font-semibold tracking-wider text-marigold uppercase">How it works</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Four steps. No chasing, no paperwork lost in email.</h2>
          <ol className="mt-12 grid gap-8 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative">
                <span className="grid size-10 place-items-center rounded-full bg-white/10 text-lg font-semibold text-marigold">{i + 1}</span>
                <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-white/70">{s.text}</p>
              </li>
            ))}
          </ol>
          <Button asChild className="mt-12 h-11 rounded-full bg-marigold px-6 text-foreground hover:bg-marigold/90">
            <Link href="/services">Start a request <ArrowRight /></Link>
          </Button>
        </div>
      </section>

      {/* ------------------------------------------------------------ about / why us */}
      <Section id="about" eyebrow="About us" title={`Why businesses choose ${cfg.firm_name}`}
        text={`Since ${SITE.founded}, we've helped founders, family businesses and growing companies with registrations, tax and compliance — combining a qualified team with a platform that keeps everything visible.`}>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {WHY.map((w) => {
            const Icon = WHY_ICONS[w.icon as keyof typeof WHY_ICONS];
            return (
              <div key={w.title} className="rounded-2xl border bg-card p-6">
                <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary"><Icon className="size-5" /></span>
                <h3 className="mt-4 font-semibold">{w.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{w.text}</p>
              </div>
            );
          })}
        </div>
      </Section>

      {/* ------------------------------------------------------------ leadership */}
      <section id="leadership" className="scroll-mt-20 border-y bg-card">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <SectionHead eyebrow="Leadership" title="Led by practising professionals" text="Partners stay involved in client work — not just in the brochure." />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {LEADERS.map((p, i) => (
              <article key={p.name} className="rounded-2xl border bg-background p-6">
                <div className="grid size-20 place-items-center rounded-2xl text-2xl font-semibold text-white"
                  style={{ background: ["var(--brand)", "oklch(0.55 0.11 250)", "oklch(0.6 0.13 60)", "oklch(0.5 0.1 300)"][i % 4] }} aria-hidden>
                  {initials(p.name)}
                </div>
                <h3 className="mt-5 text-lg font-semibold">{p.name}</h3>
                <p className="text-sm font-medium text-primary">{p.role}</p>
                <p className="text-xs text-muted-foreground">{p.creds}</p>
                <p className="mt-3 text-sm text-muted-foreground">{p.bio}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ clients */}
      <Section id="clients" eyebrow="Clients" title="Trusted by businesses across industries"
        text="From first-time founders to established companies, here are some of the organisations we work with.">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CLIENTS.map((c) => (
            <li key={c} className="flex h-20 items-center justify-center gap-2.5 rounded-2xl border bg-card px-4 text-center font-semibold text-foreground/70">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-xs">{initials(c)}</span>{c}
            </li>
          ))}
        </ul>
        <div className="mt-10">
          <h3 className="mb-3 text-sm font-semibold tracking-wider text-muted-foreground uppercase">Industries we serve</h3>
          <div className="flex flex-wrap gap-2">
            {INDUSTRIES.map((i) => <span key={i} className="rounded-full border bg-card px-4 py-1.5 text-sm">{i}</span>)}
          </div>
        </div>
      </Section>

      {/* ------------------------------------------------------------ FAQ */}
      <section id="faq" className="scroll-mt-20 border-y bg-card">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
          <SectionHead eyebrow="FAQ" title="Questions we're often asked" text="Can't find your answer? Send us a message — we reply within one working day." />
          <div className="divide-y rounded-2xl border bg-background">
            {FAQ.map((f) => (
              <details key={f.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {f.q}<span className="text-xl text-primary transition group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ contact */}
      <section id="contact" className="scroll-mt-20">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <SectionHead eyebrow="Contact us" title="Let's talk about what you need" text="Tell us about your business and we'll recommend the right service and give you a clear fee." />
            <ul className="space-y-5">
              <ContactLine icon={Phone} label="Call us" value={SITE.phone} href={`tel:${SITE.phone.replace(/\s/g, "")}`} />
              <ContactLine icon={MessageCircle} label="WhatsApp" value={SITE.whatsapp} href={`https://wa.me/${SITE.whatsapp.replace(/\D/g, "")}`} />
              <ContactLine icon={Mail} label="Email" value={SITE.email} href={`mailto:${SITE.email}`} />
              <ContactLine icon={MapPin} label="Office" value={SITE.address.join(", ")} />
              <ContactLine icon={Clock} label="Hours" value={SITE.hours} />
            </ul>
          </div>
          <ContactForm services={services} />
        </div>
      </section>

      {/* ------------------------------------------------------------ CTA */}
      <section className="px-4 pb-20 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 rounded-3xl bg-secondary p-8 sm:p-12 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Already a client?</h2>
            <p className="mt-2 text-muted-foreground">Log in to upload documents, answer questions, approve estimates and download your deliverables.</p>
          </div>
          <div className="flex gap-3">
            <Button asChild variant="outline" className="h-11 rounded-full bg-card px-6"><Link href="/login">Client login</Link></Button>
            <Button asChild className="h-11 rounded-full px-6"><Link href="/services">Start a new request</Link></Button>
          </div>
        </div>
      </section>
    </>
  );
}

function Section({ id, eyebrow, title, text, children }: { id: string; eyebrow: string; title: string; text?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <SectionHead eyebrow={eyebrow} title={title} text={text} />
        {children}
      </div>
    </section>
  );
}

function SectionHead({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <div className="mb-10 max-w-2xl">
      <p className="text-sm font-semibold tracking-wider text-primary uppercase">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {text && <p className="mt-3 text-lg text-muted-foreground">{text}</p>}
    </div>
  );
}

function ContactLine({ icon: Icon, label, value, href }: { icon: typeof Phone; label: string; value: string; href?: string }) {
  return (
    <li className="flex gap-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><Icon className="size-5" /></span>
      <span>
        <span className="block text-sm text-muted-foreground">{label}</span>
        {href ? <a href={href} className="font-medium hover:text-primary">{value}</a> : <span className="font-medium">{value}</span>}
      </span>
    </li>
  );
}

/** Illustrative mock of the client portal's request tracker (decorative). */
function HeroVisual() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-md">
      <div className="absolute -top-6 -right-4 size-40 rounded-full bg-marigold/30 blur-3xl" />
      <div className="relative rounded-3xl border bg-card p-5 shadow-xl">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary"><ServiceIcon name="receipt" className="size-5" /></span>
          <div className="flex-1"><div className="font-semibold">GST Registration</div><div className="text-xs text-muted-foreground">Request SR-2026-000123</div></div>
          <Chip tone="info">In progress</Chip>
        </div>
        <ol className="mt-5 space-y-3">
          {[["Documents verified", true], ["Application filed", true], ["Officer verification", false], ["GSTIN certificate", false]].map(([t, done], i) => (
            <li key={String(t)} className="flex items-center gap-3 text-sm">
              {done ? <CheckCircle2 className="size-5 text-primary" /> : <span className={`grid size-5 place-items-center rounded-full border-2 ${i === 2 ? "border-primary" : ""}`} />}
              <span className={done ? "" : "text-muted-foreground"}>{t as string}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="relative -mt-4 ml-10 rounded-2xl border bg-card p-4 shadow-lg">
        <div className="flex items-center gap-2 text-sm"><MessageCircle className="size-4 text-[var(--tone-action-fg)]" /><span className="font-medium">Your expert asked a question</span></div>
        <p className="mt-1 text-xs text-muted-foreground">&ldquo;Could you upload the rent agreement for the new premises?&rdquo;</p>
      </div>
    </div>
  );
}
