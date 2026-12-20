import { ArrowLeft, ArrowRight, CheckCircle2, Clock, FileText, IndianRupee } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ServiceIcon } from "@/components/shared/bits";
import { ContactForm } from "@/components/site/contact-form";
import { Button } from "@/components/ui/button";
import { publicService, publicServices } from "@/lib/server-api";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await publicService((await params).slug);
  return s ? { title: s.name, description: s.summary } : { title: "Service not found" };
}

export default async function ServicePage({ params }: Props) {
  const { slug } = await params;
  const [s, all] = await Promise.all([publicService(slug), publicServices()]);
  if (!s) notFound();
  const related = all.filter((x) => x.category_code === s.category_code && x.slug !== s.slug).slice(0, 3);
  // Signed-out visitors are sent to log in (or sign up) first and land back on the request form.
  const start = `/portal/services/${s.slug}/request`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Link href="/services" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All services
      </Link>
      <header className="flex flex-col gap-6 rounded-3xl border bg-card p-6 sm:flex-row sm:items-center sm:p-10">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-secondary text-primary"><ServiceIcon name={s.icon} className="size-8" /></span>
        <div className="flex-1">
          <p className="text-sm font-medium text-primary">{s.category}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">{s.name}</h1>
          <p className="mt-2 text-lg text-muted-foreground">{s.summary}</p>
        </div>
        <Button asChild className="h-12 rounded-xl px-6 text-base"><Link href={start}>Request this service <ArrowRight /></Link></Button>
      </header>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Fact icon={Clock} label="Typical timeline" value={s.timeline ?? `About ${s.turnaround_days} days`} />
        <Fact icon={IndianRupee} label="Fee" value={s.fee_text ?? "On request"} />
        <Fact icon={FileText} label="Documents" value={`${s.documents.filter((d) => d.mandatory).length} required`} />
      </div>

      <div className="mt-12 grid gap-12 md:grid-cols-[1.4fr_1fr]">
        <div className="space-y-12">
          <section>
            <h2 className="text-xl font-semibold">What it is</h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">{s.description}</p>
          </section>
          <section>
            <h2 className="text-xl font-semibold">How we do it</h2>
            <ol className="mt-5">
              {[{ name: "You submit the request and documents online" }, ...s.steps, { name: "We deliver the final documents to your portal" }].map((st, i, arr) => (
                <li key={i} className="relative flex gap-4 pb-5 last:pb-0">
                  {i < arr.length - 1 && <span className="absolute top-8 left-[15px] h-[calc(100%-1.5rem)] w-px bg-border" aria-hidden />}
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold text-primary">{i + 1}</span>
                  <span className="pt-1">{st.name}</span>
                </li>
              ))}
            </ol>
          </section>
          {s.eligibility && (
            <section>
              <h2 className="text-xl font-semibold">Who needs it</h2>
              <div className="mt-3 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{s.eligibility}</div>
            </section>
          )}
        </div>
        <aside className="space-y-6 md:sticky md:top-24 md:self-start">
          <div className="rounded-3xl border bg-card p-6">
            <h2 className="font-semibold">Documents you&apos;ll need</h2>
            <ul className="mt-4 space-y-3">
              {s.documents.map((d) => (
                <li key={d.name} className="flex gap-2.5 text-sm">
                  <CheckCircle2 className={d.mandatory ? "mt-0.5 size-4 shrink-0 text-primary" : "mt-0.5 size-4 shrink-0 text-muted-foreground/50"} />
                  <span>{d.name}{!d.mandatory && <span className="text-muted-foreground"> (if applicable)</span>}
                    {d.description && <span className="block text-xs text-muted-foreground">{d.description}</span>}</span>
                </li>
              ))}
            </ul>
            <Button asChild className="mt-6 h-12 w-full rounded-xl text-base"><Link href={start}>Request this service</Link></Button>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              {s.requires_estimate ? "You'll approve an estimate before any work starts." : "Pay securely once you submit; work starts right away."}
            </p>
          </div>
        </aside>
      </div>

      <section className="mt-16 grid gap-10 lg:grid-cols-[1fr_1.3fr]" id="enquire">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Have a question first?</h2>
          <p className="mt-2 text-muted-foreground">Send us a message about {s.name.toLowerCase()} and an expert will get back to you within one working day.</p>
          {related.length > 0 && (
            <div className="mt-8">
              <h3 className="mb-3 text-sm font-semibold tracking-wider text-muted-foreground uppercase">Related services</h3>
              <ul className="space-y-2">
                {related.map((r) => (
                  <li key={r.id}>
                    <Link href={`/services/${r.slug}`} className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 hover:border-primary/40">
                      <ServiceIcon name={r.icon} className="size-5 text-primary" /><span className="flex-1 font-medium">{r.name}</span><ArrowRight className="size-4 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <ContactForm services={all} defaultServiceId={s.id} />
      </section>
    </div>
  );
}

function Fact({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border bg-card p-4">
      <Icon className="mt-0.5 size-5 text-primary" />
      <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-sm font-medium">{value}</div></div>
    </div>
  );
}
