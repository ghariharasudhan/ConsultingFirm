"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Empty, ServiceIcon } from "@/components/shared/bits";
import { PageShell, Pills } from "@/components/shared/kit";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { timelineDays } from "@/lib/format";
import type { ServiceCard } from "@/lib/types";

export default function PortalServices() {
  const { data = [], isLoading } = useQuery({ queryKey: ["public-services"], queryFn: () => api.get<ServiceCard[]>("/public/catalog/services") });
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const cats = useMemo(() => [...new Map(data.map((s) => [s.category.id, s.category.name])).entries()], [data]);
  const shown = data.filter((s) => (cat === "all" || s.category.id === cat) &&
    `${s.name} ${s.summary} ${s.category.name}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <PageShell title="Services" subtitle="Pick a service to see what we need and request it.">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Pills value={cat} onChange={setCat} options={[{ value: "all", label: "All" }, ...cats.map(([id, name]) => ({ value: id, label: name }))]} />
        <div className="relative ml-auto w-full sm:w-72">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search services" className="h-10 rounded-full pl-9" />
        </div>
      </div>
      {!isLoading && shown.length === 0 ? (
        <Empty icon={Search} title={data.length ? "No services match" : "No services yet"}>
          {data.length ? "Try another word." : "Our team is still adding services."}
        </Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((s) => (
            <Link key={s.id} href={`/portal/services/${s.slug}`}
              className="group flex flex-col rounded-2xl border bg-card/80 p-5 shadow-[var(--card-shadow)] transition-colors hover:border-primary/40">
              <div className="flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-xl bg-secondary text-primary"><ServiceIcon className="size-5" /></span>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{s.category.name}</span>
              </div>
              <h2 className="mt-4 font-semibold">{s.name}</h2>
              <p className="mt-1 flex-1 text-sm text-muted-foreground">{s.summary}</p>
              <div className="mt-4 flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{timelineDays(s.timeline)}</span>
                <ArrowRight className="size-4 text-primary transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </PageShell>
  );
}
