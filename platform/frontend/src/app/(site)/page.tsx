import {
  Activity, ArrowRight, Bell, CircleHelp, Clock, Lock, Mail, MapPin, MessageCircle, Phone, Receipt, Shield, UserCheck,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Band, Fold, H2, Section, Workflow } from "@/components/site/blocks";
import { ContactForm } from "@/components/site/contact-form";
import { Leaders } from "@/components/site/leaders";
import { ServicesExplorer } from "@/components/site/services-explorer";
import { Button } from "@/components/ui/button";
import { CLIENTS, FAQ, INDUSTRIES, LEADERS, SITE, STATS, STEPS, WHY } from "@/content/site";
import { publicCategories, publicServices, siteConfig } from "@/lib/server-api";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { firm_name } = await siteConfig();
  return { title: { absolute: `${firm_name} – ${SITE.tagline}` }, description: SITE.heroText };
}

const WHY_ICONS = { "user-check": UserCheck, shield: Shield, lock: Lock, receipt: Receipt, activity: Activity, bell: Bell } as const;

export default async function HomePage() {
  const [cfg, services, categories] = await Promise.all([siteConfig(), publicServices(), publicCategories()]);

  return (
    <>
      {/* ------------------------------------------------------------ hero */}
      <Band center label={SITE.tagline} text={SITE.heroText} title={
        <>
          <span className="block bg-gradient-to-r from-[#7cc6ff] via-[#d7e9ff] to-[#7cc6ff] bg-clip-text pb-1 text-[40px] leading-[1.1] font-medium tracking-[-.035em] text-transparent sm:text-[56px] lg:text-[72px]">{SITE.heroTitle}</span>
          <span className="mt-2 block text-[22px] font-light tracking-[-.01em] text-white/90 sm:text-[30px]">{SITE.heroTitleEnd}</span>
        </>
      }>
        <form action="/services" className="mt-8 flex w-full max-w-xl gap-2 rounded-full border bg-card p-1.5 text-foreground">
          <input name="q" placeholder="What do you need? e.g. GST registration" aria-label="Search services"
            className="min-w-0 flex-1 bg-transparent px-4 text-base outline-none" />
          <Button type="submit">Find service</Button>
        </form>
      </Band>

      {/* ------------------------------------------------------------ stats */}
      <section className="border-y bg-card">
        <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-10 sm:px-6 md:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.label} className="text-center">
              <dt className="sr-only">{s.label}</dt>
              <dd className="text-[28px] leading-[1.15] font-bold tracking-tight text-primary tabular">{s.value}</dd>
              <dd className="mt-1 text-sm text-muted-foreground">{s.label}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ------------------------------------------------------------ services */}
      <Section id="services" title="Everything your business needs to stay compliant">
        <ServicesExplorer services={services} categories={categories} limit={3} showSearch={false} />
      </Section>

      {/* ------------------------------------------------------------ how it works */}
      <Section white title="Four steps. No chasing, no paperwork lost in email.">
        <Workflow steps={STEPS.map((s) => (
          <div key={s.title}><h3 className="text-md font-semibold text-foreground">{s.title}</h3><p className="mt-1 text-sm">{s.text}</p></div>
        ))} />
        <Button asChild className="mt-8"><Link href="/request">Start a request <ArrowRight /></Link></Button>
      </Section>

      {/* ------------------------------------------------------------ about / why us */}
      <Section id="about" title={`Why businesses choose ${cfg.firm_name}`}>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {WHY.map((w) => {
            const Icon = WHY_ICONS[w.icon as keyof typeof WHY_ICONS];
            return (
              <div key={w.title} className="rounded-2xl border bg-card p-6">
                <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary"><Icon className="size-5" /></span>
                <h3 className="mt-4 text-md font-semibold">{w.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{w.text}</p>
              </div>
            );
          })}
        </div>
      </Section>

      {/* ------------------------------------------------------------ leadership */}
      <Section white id="leadership" title="Led by practising professionals">
        <Leaders limit={4} className="lg:grid-cols-4" />
        {LEADERS.length > 4 && (
          <div className="mt-8 text-center">
            <Link href="/leadership" className="inline-flex items-center gap-1.5 rounded-full border bg-card px-5 py-2.5 text-sm font-semibold hover:border-primary/40">
              View all {LEADERS.length} leaders <ArrowRight className="size-4" />
            </Link>
          </div>
        )}
      </Section>

      {/* ------------------------------------------------------------ clients */}
      <Section id="clients" title="Trusted by businesses across industries">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CLIENTS.map((c) => (
            <li key={c.name} className="flex h-24 items-center gap-4 rounded-2xl border bg-card px-5">
              <Image src={c.logo} alt="" className="h-12 w-auto max-w-24 shrink-0 object-contain" />
              <span className="text-md font-semibold">{c.name}</span>
            </li>
          ))}
        </ul>
        <div className="mt-10">
          <h3 className="mb-3 text-md font-semibold">Industries we serve</h3>
          <div className="flex flex-wrap gap-2">
            {INDUSTRIES.map((i) => <span key={i} className="rounded-full border bg-card px-4 py-1.5 text-sm">{i}</span>)}
          </div>
        </div>
      </Section>

      {/* ------------------------------------------------------------ FAQ */}
      <Section white id="faq" className="grid gap-10 lg:grid-cols-[1fr_1.6fr]">
        <h2 className={cn("mb-6", H2)}>Questions we&apos;re often asked</h2>
        <div className="space-y-3">
          {FAQ.map((f, i) => <Fold key={f.q} icon={CircleHelp} title={f.q} open={i === 0}><p className="text-[15px] text-ink-body">{f.a}</p></Fold>)}
        </div>
      </Section>

      {/* ------------------------------------------------------------ contact */}
      <Section id="contact" className="grid gap-10 lg:grid-cols-[1fr_1.3fr]">
        <div>
          <h2 className={cn("mb-6", H2)}>Let&apos;s talk about what you need</h2>
          <ul className="space-y-5">
            {SITE.phones.map((p) => <ContactLine key={p} icon={Phone} label="Call us" value={p} href={`tel:${p.replace(/\s/g, "")}`} />)}
            <ContactLine icon={MessageCircle} label="WhatsApp" value={SITE.whatsapp} href={`https://wa.me/${SITE.whatsapp.replace(/\D/g, "")}`} />
            <ContactLine icon={Mail} label="Email" value={SITE.email} href={`mailto:${SITE.email}`} />
            <ContactLine icon={MapPin} label="Office" value={SITE.address.join(", ")} />
            <ContactLine icon={Clock} label="Hours" value={SITE.hours} />
          </ul>
        </div>
        <ContactForm services={services} />
      </Section>

      {/* ------------------------------------------------------------ CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-secondary p-8 sm:p-12 md:flex-row md:items-center">
          <div>
            <h2 className={H2}>Already a client?</h2>
            <p className="mt-2 text-muted-foreground">Log in to upload documents, answer questions, approve estimates and download your deliverables.</p>
          </div>
          <div className="flex gap-3">
            <Button asChild variant="outline" className="bg-card"><Link href="/login">Client login</Link></Button>
            <Button asChild><Link href="/request">Start a new request</Link></Button>
          </div>
        </div>
      </section>
    </>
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
