"use client";

import { ArrowRight, Clock, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Empty, ServiceIcon } from "@/components/shared/bits";
import { Input } from "@/components/ui/input";
import type { Category, ServiceCard } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Category tabs + search over the public catalog. `limit` shows a teaser grid on the home page. */
export function ServicesExplorer({ services, categories, limit, initialQuery = "", showSearch = true }: {
  services: ServiceCard[]; categories: Category[]; limit?: number; initialQuery?: string; showSearch?: boolean;
}) {
  const [q, setQ] = useState(initialQuery);
  const [cat, setCat] = useState("all");
  const used = categories.filter((c) => services.some((s) => s.category_code === c.code));
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return services.filter((s) => (cat === "all" || s.category_code === cat) &&
      (!needle || `${s.name} ${s.summary} ${s.category}`.toLowerCase().includes(needle)));
  }, [services, q, cat]);
  const visible = limit ? shown.slice(0, limit) : shown;

  return (
    <div>
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Practice areas">
          {[{ code: "all", name: "All" }, ...used].map((c) => (
            <button key={c.code} role="tab" aria-selected={cat === c.code} onClick={() => setCat(c.code)}
              className={cn("rounded-full border px-4 py-1.5 text-sm font-medium transition",
                cat === c.code ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/40")}>
              {c.name}
            </button>
          ))}
        </div>
        {showSearch && (
          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search services" className="h-10 rounded-full bg-card pl-10" aria-label="Search services" />
          </div>
        )}
      </div>
      {!visible.length ? <Empty icon={Search} title="No services match">Try another word, or contact us — we probably do it.</Empty> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((s) => (
            <Link key={s.id} href={`/services/${s.slug}`}
              className="group flex flex-col rounded-2xl border bg-card p-5 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
              <div className="flex items-start justify-between">
                <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary"><ServiceIcon name={s.icon} className="size-5" /></span>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{s.category}</span>
              </div>
              <h3 className="mt-4 text-[17px] font-semibold leading-snug">{s.name}</h3>
              <p className="mt-1.5 line-clamp-3 flex-1 text-sm text-muted-foreground">{s.summary}</p>
              <div className="mt-4 flex items-center justify-between border-t pt-4 text-sm">
                <span className="flex items-center gap-1.5 text-muted-foreground"><Clock className="size-4" /> ~{s.turnaround_days} days</span>
                <span className="font-semibold">{s.base_fee ? s.fee_text : "Quoted"}</span>
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary">Learn more <ArrowRight className="size-4 transition group-hover:translate-x-0.5" /></span>
            </Link>
          ))}
        </div>
      )}
      {limit && shown.length > limit && (
        <div className="mt-8 text-center">
          <Link href="/services" className="inline-flex items-center gap-1.5 rounded-full border bg-card px-5 py-2.5 text-sm font-semibold hover:border-primary/40">
            View all {shown.length} services <ArrowRight className="size-4" />
          </Link>
        </div>
      )}
    </div>
  );
}
