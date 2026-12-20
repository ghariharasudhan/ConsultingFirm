import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Chip, ServiceIcon } from "@/components/shared/bits";
import { relative } from "@/lib/format";
import type { CustomerRequestRow } from "@/lib/types";

export function RequestCard({ r }: { r: CustomerRequestRow }) {
  const href = r.raw_status === "draft" ? `/portal/services/${r.service_slug}/request?draft=${r.id}` : `/portal/requests/${r.id}`;
  return (
    <Link href={href} className="group flex items-center gap-4 rounded-2xl border bg-card p-4 transition hover:border-primary/40 hover:shadow-sm">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
        <ServiceIcon name={r.icon} className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold">{r.service}</span>
          {r.financial_year && <span className="text-sm text-muted-foreground">FY {r.financial_year}</span>}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Chip tone={r.tone}>{r.status}</Chip>
          <span>{r.number}</span>
          <span aria-hidden>·</span>
          <span>Updated {relative(r.updated_at)}</span>
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />
    </Link>
  );
}
