"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, CircleAlert, FileClock, Wallet } from "lucide-react";
import Link from "next/link";
import { RequestCard } from "@/components/portal/request-card";
import { Empty, ServiceIcon } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api";
import { date, money } from "@/lib/format";
import type { CustomerRequestRow, Invoice, ServiceCard } from "@/lib/types";

interface Dashboard {
  counts: { active: number; action_needed: number; drafts: number; completed: number; amount_due: string };
  action_needed: CustomerRequestRow[];
  recent: CustomerRequestRow[];
  open_invoices: Invoice[];
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function PortalHome() {
  const { data: me } = useMe();
  const { data, isLoading } = useQuery({ queryKey: ["portal", "dashboard"], queryFn: () => api.get<Dashboard>("/portal/dashboard") });
  const { data: services } = useQuery({ queryKey: ["catalog", "services"], queryFn: () => api.get<ServiceCard[]>("/catalog/services") });
  const first = me?.full_name.split(" ")[0];

  return (
    <div className="space-y-10">
      <section>
        <p className="text-sm text-muted-foreground">{me?.organisations?.[0]?.name}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{greeting()}{first ? `, ${first}` : ""}</h1>
      </section>

      {isLoading ? <Skeleton className="h-28 rounded-2xl" /> : data && data.action_needed.length > 0 ? (
        <section aria-labelledby="todo" className="rounded-2xl border border-[var(--tone-action-fg)]/25 bg-[var(--tone-action-bg)]/60 p-5 sm:p-6">
          <h2 id="todo" className="flex items-center gap-2 font-semibold text-[var(--tone-action-fg)]">
            <CircleAlert className="size-5" /> {data.action_needed.length === 1 ? "One thing needs you" : `${data.action_needed.length} things need you`}
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {data.action_needed.map((r) => (
              <li key={r.id}>
                <Link href={r.raw_status === "draft" ? `/portal/services/${r.service_slug}/request?draft=${r.id}` : `/portal/requests/${r.id}`}
                  className="group flex items-center gap-3 rounded-xl bg-card p-4 shadow-sm ring-1 ring-border transition hover:ring-primary/40">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><ServiceIcon name={r.icon} className="size-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{r.next_action}</span>
                    <span className="block truncate text-sm text-muted-foreground">{r.service} · {r.number}</span>
                  </span>
                  <ArrowRight className="size-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : data ? (
        <section className="flex items-center gap-3 rounded-2xl tone-success p-5">
          <CheckCircle2 className="size-5" /><span className="font-medium">Nothing needs your attention right now.</span>
        </section>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "In progress", value: data?.counts.active, icon: FileClock, href: "/portal/requests?tab=active" },
          { label: "Completed", value: data?.counts.completed, icon: CheckCircle2, href: "/portal/requests?tab=done" },
          { label: "Amount due", value: data ? money(data.counts.amount_due) : undefined, icon: Wallet, href: "/portal/payments" },
        ].map((s) => (
          <Link key={s.label} href={s.href} className="rounded-2xl border bg-card p-5 transition hover:border-primary/40">
            <s.icon className="size-5 text-primary" />
            <div className="mt-3 text-2xl font-semibold tabular">{s.value ?? "–"}</div>
            <div className="text-sm text-muted-foreground">{s.label}</div>
          </Link>
        ))}
      </section>

      <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent requests</h2>
            <Link href="/portal/requests" className="text-sm font-medium text-primary hover:underline">View all</Link>
          </div>
          {data && !data.recent.length ? (
            <Empty title="No requests yet">Pick a service to get started – we&apos;ll tell you exactly which documents we need.</Empty>
          ) : (
            <div className="space-y-3">{data?.recent.map((r) => <RequestCard key={r.id} r={r} />)}</div>
          )}
        </section>

        <aside className="space-y-8">
          {!!data?.open_invoices.length && (
            <section>
              <h2 className="mb-4 text-lg font-semibold">Invoices to pay</h2>
              <div className="divide-y rounded-2xl border bg-card">
                {data.open_invoices.map((i) => (
                  <Link key={i.id} href="/portal/payments" className="flex items-center justify-between gap-3 p-4 hover:bg-muted/50">
                    <span>
                      <span className="block font-medium">{i.number}</span>
                      <span className={i.overdue ? "text-sm text-[var(--tone-danger-fg)]" : "text-sm text-muted-foreground"}>
                        {i.overdue ? "Overdue since " : "Due "}{date(i.due_date)}
                      </span>
                    </span>
                    <span className="font-semibold tabular">{money(i.outstanding)}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
          <section>
            <h2 className="mb-4 text-lg font-semibold">Start something new</h2>
            <div className="grid gap-2">
              {services?.slice(0, 5).map((s) => (
                <Link key={s.id} href={`/portal/services/${s.slug}`} className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 hover:border-primary/40">
                  <ServiceIcon name={s.icon} className="size-5 text-primary" />
                  <span className="flex-1 font-medium">{s.name}</span>
                  <ArrowRight className="size-4 text-muted-foreground" />
                </Link>
              ))}
              <Button asChild variant="outline" className="mt-1 h-10 rounded-xl"><Link href="/portal/services">Browse all services</Link></Button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
