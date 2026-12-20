"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, FileText, IndianRupee } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ServiceIcon } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { ServiceDetail } from "@/lib/types";

export default function ServicePage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: s } = useQuery({ queryKey: ["catalog", "service", slug], queryFn: () => api.get<ServiceDetail>(`/catalog/services/${slug}`) });
  if (!s) return <Skeleton className="h-96 rounded-2xl" />;

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/portal/services" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All services
      </Link>
      <header className="flex flex-col gap-6 rounded-3xl border bg-card p-6 sm:flex-row sm:items-center sm:p-8">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-secondary text-primary"><ServiceIcon name={s.icon} className="size-8" /></span>
        <div className="flex-1">
          <p className="text-sm font-medium text-primary">{s.category}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{s.name}</h1>
          <p className="mt-2 text-muted-foreground">{s.summary}</p>
        </div>
      </header>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Fact icon={Clock} label="Typical timeline" value={s.timeline ?? `About ${s.turnaround_days} days`} />
        <Fact icon={IndianRupee} label="Fee" value={s.fee_text ?? "On request"} />
        <Fact icon={FileText} label="Documents" value={`${s.documents.filter((d) => d.mandatory).length} required`} />
      </div>

      <div className="mt-10 grid gap-10 md:grid-cols-[1.3fr_1fr]">
        <div className="space-y-10">
          <section>
            <h2 className="text-lg font-semibold">About this service</h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">{s.description}</p>
          </section>
          <section>
            <h2 className="text-lg font-semibold">How it works</h2>
            <ol className="mt-4 space-y-0">
              {[{ name: "You submit the request and documents" }, ...s.steps, { name: "We deliver the final documents to you" }].map((st, i, arr) => (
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
              <h2 className="text-lg font-semibold">Who needs this</h2>
              <div className="mt-3 space-y-1.5 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{s.eligibility}</div>
            </section>
          )}
        </div>

        <aside className="md:sticky md:top-24 md:self-start">
          <div className="rounded-3xl border bg-card p-6">
            <h2 className="font-semibold">What you&apos;ll need</h2>
            <ul className="mt-4 space-y-3">
              {s.documents.map((d) => (
                <li key={d.name} className="flex gap-2.5 text-sm">
                  <CheckCircle2 className={d.mandatory ? "mt-0.5 size-4 shrink-0 text-primary" : "mt-0.5 size-4 shrink-0 text-muted-foreground/50"} />
                  <span>
                    {d.name}{!d.mandatory && <span className="text-muted-foreground"> (if applicable)</span>}
                    {d.description && <span className="block text-xs text-muted-foreground">{d.description}</span>}
                  </span>
                </li>
              ))}
            </ul>
            <Button asChild className="mt-6 h-12 w-full rounded-xl text-base">
              <Link href={`/portal/services/${s.slug}/request`}>Start request <ArrowRight /></Link>
            </Button>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              {s.requires_estimate ? "We'll send you an estimate to approve before work starts." : "You can save and finish later."}
            </p>
          </div>
        </aside>
      </div>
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
