"use client";

import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { WorkTitle } from "@/components/work/work-shell";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

type Bucket = "current" | "1_30" | "31_60" | "61_90" | "90_plus";
interface Ageing {
  rows: ({ org_id: string; customer: string; total: string; invoices: number } & Record<Bucket, string>)[];
  totals: Record<Bucket | "total", string>;
}
const BUCKETS: [Bucket, string][] = [["current", "Not yet due"], ["1_30", "1–30 days"], ["31_60", "31–60"], ["61_90", "61–90"], ["90_plus", "90+"]];

export default function AgeingPage() {
  const { data } = useQuery({ queryKey: ["finance", "ageing"], queryFn: () => api.get<Ageing>("/finance/ar-ageing") });
  if (!data) return <Skeleton className="h-64" />;
  const total = Number(data.totals.total) || 1;
  return (
    <>
      <WorkTitle title="Receivables ageing" subtitle={`${money(data.totals.total)} outstanding, by days past the due date.`} />
      <div className="mb-4 flex h-3 overflow-hidden rounded-full bg-muted">
        {BUCKETS.map(([b], i) => <span key={b} style={{ width: `${(Number(data.totals[b]) / total) * 100}%`, background: ["var(--chart-5)", "var(--chart-2)", "oklch(0.7 0.15 50)", "var(--chart-4)", "oklch(0.45 0.18 25)"][i] }} />)}
      </div>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-[13px] tabular">
          <thead className="border-b bg-muted/50 text-[11.5px] text-muted-foreground"><tr>
            <th className="px-3 py-2 text-left font-medium">Customer</th><th className="px-3 py-2 text-right font-medium">Invoices</th>
            {BUCKETS.map(([b, l]) => <th key={b} className="px-3 py-2 text-right font-medium">{l}</th>)}
            <th className="px-3 py-2 text-right font-medium">Total</th></tr></thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.org_id} className="border-b last:border-0">
                <td className="px-3 py-1.5 font-medium">{r.customer}</td><td className="px-3 py-1.5 text-right">{r.invoices}</td>
                {BUCKETS.map(([b], i) => <td key={b} className={cn("px-3 py-1.5 text-right", Number(r[b]) === 0 && "text-muted-foreground/50", i >= 2 && Number(r[b]) > 0 && "text-[var(--tone-danger-fg)]")}>{Number(r[b]) ? money(r[b]) : "–"}</td>)}
                <td className="px-3 py-1.5 text-right font-semibold">{money(r.total)}</td>
              </tr>
            ))}
            {!data.rows.length && <tr><td colSpan={8} className="p-6 text-center text-xs text-muted-foreground">Nothing outstanding.</td></tr>}
          </tbody>
          <tfoot className="border-t bg-muted/40 font-semibold"><tr>
            <td className="px-3 py-2">Total</td><td />
            {BUCKETS.map(([b]) => <td key={b} className="px-3 py-2 text-right">{money(data.totals[b])}</td>)}
            <td className="px-3 py-2 text-right">{money(data.totals.total)}</td></tr></tfoot>
        </table>
      </div>
    </>
  );
}
