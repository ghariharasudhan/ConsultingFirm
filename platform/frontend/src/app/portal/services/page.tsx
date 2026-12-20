"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Clock, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { PageTitle } from "@/components/portal/portal-shell";
import { Empty, ServiceIcon } from "@/components/shared/bits";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { Category, ServiceCard } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function ServicesPage() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const { data: services, isLoading } = useQuery({ queryKey: ["catalog", "services"], queryFn: () => api.get<ServiceCard[]>("/catalog/services") });
  const { data: cats } = useQuery({ queryKey: ["catalog", "categories"], queryFn: () => api.get<Category[]>("/catalog/categories") });

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (services ?? []).filter((s) =>
      (cat === "all" || s.category_code === cat) &&
      (!needle || `${s.name} ${s.summary} ${s.category}`.toLowerCase().includes(needle)));
  }, [services, q, cat]);
  const usedCats = (cats ?? []).filter((c) => services?.some((s) => s.category_code === c.code));

  return (
    <>
      <PageTitle title="Services" subtitle="Choose a service to get started. We'll show you exactly what we need from you." />
      <div className="relative mb-5 max-w-xl">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search services, e.g. GST, ITR, company…"
          className="h-12 rounded-full bg-card pl-12 text-base" aria-label="Search services" />
      </div>
      <div className="mb-8 flex flex-wrap gap-2" role="tablist" aria-label="Categories">
        {[{ code: "all", name: "All services" }, ...usedCats].map((c) => (
          <button key={c.code} role="tab" aria-selected={cat === c.code} onClick={() => setCat(c.code)}
            className={cn("rounded-full border px-4 py-1.5 text-sm font-medium transition",
              cat === c.code ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/40")}>
            {c.name}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-52 rounded-2xl" />)}</div>
      ) : !shown.length ? (
        <Empty icon={Search} title="No services match your search">Try a different word, or browse all services.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((s) => (
            <Link key={s.id} href={`/portal/services/${s.slug}`}
              className="group flex flex-col rounded-2xl border bg-card p-5 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
              <div className="flex items-start justify-between">
                <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary"><ServiceIcon name={s.icon} className="size-5" /></span>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{s.category}</span>
              </div>
              <h3 className="mt-4 text-[17px] font-semibold leading-snug">{s.name}</h3>
              <p className="mt-1.5 line-clamp-3 flex-1 text-sm text-muted-foreground">{s.summary}</p>
              <div className="mt-4 flex items-center justify-between border-t pt-4 text-sm">
                <span className="flex items-center gap-1.5 text-muted-foreground"><Clock className="size-4" /> ~{s.turnaround_days} days</span>
                <span className="font-semibold">{s.base_fee ? s.fee_text : "Get a quote"}</span>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                Request service <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
