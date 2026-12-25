import { ArrowRight, CalendarClock, Clock, FileText, IndianRupee, Info, Receipt, UserCheck, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ServiceIcon } from "@/components/shared/bits";
import { Fees } from "@/components/shared/service-facts";
import { Band, Fold, H2, Section, Workflow } from "@/components/site/blocks";
import { ContactForm } from "@/components/site/contact-form";
import { Button } from "@/components/ui/button";
import { money, timelineDays } from "@/lib/format";
import { publicService, publicServices } from "@/lib/server-api";
import type { Fee } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await publicService((await params).slug);
  return s ? { title: s.name, description: s.summary } : { title: "Service not found" };
}

/** Our lowest listed fee: "₹1,999", "From ₹1,999", or "On request" when none is listed. */
function ourFee(fees: Fee[]): string {
  const ours = fees.filter((f) => f.kind === "professional" && f.amount_min !== null);
  if (!ours.length) return "On request";
  const lowest = money(Math.min(...ours.map((f) => Number(f.amount_min))));
  return ours.length === 1 && ours[0].amount_max === null && !ours[0].unit ? lowest : `From ${lowest}`;
}

export default async function ServicePage({ params }: Props) {
  const { slug } = await params;
  const [s, all] = await Promise.all([publicService(slug), publicServices()]);
  if (!s) notFound();
  const related = all.filter((x) => x.category.id === s.category.id && x.slug !== s.slug).slice(0, 3);
  // "Request a service": existing customers sign in, new customers register with this request.
  const start = `/request?service=${encodeURIComponent(s.slug)}`;

  // The first sentence introduces the service; the rest goes under "Good to know".
  const text = s.description ?? s.summary;
  const cut = text.indexOf(". ");
  const lead = cut > 0 ? text.slice(0, cut + 1) : text;
  const goodToKnow = [...(cut > 0 ? [text.slice(cut + 2)] : []), ...s.details];

  const facts: [LucideIcon, string, string][] = [
    [Clock, "Timeline", timelineDays(s.timeline) ?? "Ongoing / by due date"],
    [Receipt, "Our fee", ourFee(s.fees)],
    [IndianRupee, "Payment", s.payment_text ?? "On request"],
    [FileText, "Documents", `${s.documents.filter((d) => d.required).length} required`],
  ];

  return (
    <div className="text-[15px]">
      <Band label={s.category.name} title={s.name} text={lead} aside={
          <div className="rounded-2xl bg-card p-6 text-foreground shadow-pop">
            <dl className="divide-y">
              {facts.map(([Icon, label, value]) => (
                <div key={label} className="flex items-center gap-3 py-3 first:pt-0">
                  <Icon className="size-[18px] shrink-0 text-link" aria-hidden />
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="ml-auto text-right font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <Button asChild className="mt-4 w-full"><Link href={start}>Request this service <ArrowRight /></Link></Button>
            <p className="mt-3 text-center text-[13px] text-muted-foreground">New customers register with this request; we approve it and email your user ID.</p>
          </div>
      } />

      {s.documents.length > 0 && (
        <Section white title="What you give us">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {s.documents.map((d) => (
              <li key={d.id} className="rounded-xl border bg-[var(--panel,var(--card))] p-4">
                <FileText className={cn("size-5", d.required ? "text-link" : "text-muted-foreground")} aria-hidden />
                <p className="mt-3 font-semibold">{d.name}{!d.required && <span className="font-normal text-muted-foreground"> (if applicable)</span>}</p>
                {d.explanation && d.explanation !== d.name && <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{d.explanation}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="What happens next">
        <Workflow steps={["You submit the request and documents online", ...s.steps, "We deliver the final documents to your portal"]} />
      </Section>

      <Section white title="The details">
        <div className="space-y-3">
          {s.eligibility.length > 0 && <Fold icon={UserCheck} title="Who can apply" open><Bullets items={s.eligibility} /></Fold>}
          {goodToKnow.length > 0 && <Fold icon={Info} title="Good to know"><Bullets items={goodToKnow} /></Fold>}
          {(s.fees.length > 0 || s.timeline.condition) && (
            <Fold icon={Receipt} title="Fees and timeline">
              <Fees fees={s.fees} />
              {s.timeline.condition && <p className={cn("text-ink-body", s.fees.length > 0 && "mt-5")}><b className="font-semibold text-foreground">Timeline:</b> {s.timeline.condition}</p>}
            </Fold>
          )}
          {s.deadlines.length > 0 && <Fold icon={CalendarClock} title="Time limits to know"><Bullets items={s.deadlines} /></Fold>}
        </div>
      </Section>

      <Section id="enquire" className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <h2 className={H2}>Have a question first?</h2>
          <p className="mt-2 text-muted-foreground">Send us a message and an expert will get back to you within one working day.</p>
          {related.length > 0 && (
            <div className="mt-8">
              <h3 className="mb-3 font-semibold">Related services</h3>
              <ul className="space-y-2">
                {related.map((r) => (
                  <li key={r.id}>
                    <Link href={`/services/${r.slug}`} className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 hover:border-primary/40">
                      <ServiceIcon className="size-5 text-link" /><span className="flex-1 font-medium">{r.name}</span><ArrowRight className="size-4 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <ContactForm services={all} defaultServiceId={s.id} />
      </Section>
    </div>
  );
}

function Bullets({ items }: { items: string[] }) {
  return <ul className="list-disc space-y-2 pl-5 text-ink-body marker:text-link">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>;
}
