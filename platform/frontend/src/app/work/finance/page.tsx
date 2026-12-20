"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Stat } from "@/components/shared/bits";
import { Skeleton } from "@/components/ui/skeleton";
import { WorkTitle } from "@/components/work/work-shell";
import { api } from "@/lib/api";
import { date, money } from "@/lib/format";
import type { Invoice } from "@/lib/types";

interface FinDash {
  counts: {
    estimates_to_prepare: number; estimates_awaiting_customer: number; proofs_to_verify: number; open_invoices: number;
    overdue_invoices: number; outstanding: string; overdue_amount: string; invoiced_this_month: string; collected_this_month: string;
  };
  overdue: Invoice[];
}

export default function FinanceOverview() {
  const router = useRouter();
  const { data } = useQuery({ queryKey: ["finance", "dashboard"], queryFn: () => api.get<FinDash>("/finance/dashboard") });
  if (!data) return <Skeleton className="h-96" />;
  const c = data.counts;
  return (
    <>
      <WorkTitle title="Finance overview" subtitle="Estimates, billing and collections across all teams." />
      <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">To do</h2>
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Payment proofs to verify" value={c.proofs_to_verify} tone={c.proofs_to_verify ? "action" : undefined} onClick={() => router.push("/work/finance/payments")} />
        <Stat label="Estimates to prepare" value={c.estimates_to_prepare} tone={c.estimates_to_prepare ? "action" : undefined} onClick={() => router.push("/work/finance/estimates")} />
        <Stat label="Estimates with customer" value={c.estimates_awaiting_customer} onClick={() => router.push("/work/finance/estimates")} />
        <Stat label="Overdue invoices" value={c.overdue_invoices} tone={c.overdue_invoices ? "danger" : undefined} onClick={() => router.push("/work/finance/ageing")} />
      </div>
      <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Money</h2>
      <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Outstanding" value={money(c.outstanding, true)} hint={`${c.open_invoices} open invoices`} onClick={() => router.push("/work/finance/invoices")} />
        <Stat label="Overdue" value={money(c.overdue_amount, true)} tone={Number(c.overdue_amount) ? "danger" : undefined} />
        <Stat label="Invoiced this month" value={money(c.invoiced_this_month, true)} />
        <Stat label="Collected this month" value={money(c.collected_this_month, true)} />
      </div>
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Overdue invoices</h2>
          <Link href="/work/finance/ageing" className="text-xs text-primary hover:underline">Ageing report</Link>
        </div>
        {data.overdue.length ? (
          <div className="overflow-hidden rounded-lg border bg-card">
            <table className="w-full text-[13px]">
              <thead className="border-b bg-muted/50 text-left text-[11.5px] text-muted-foreground"><tr>
                <th className="px-3 py-2 font-medium">Invoice</th><th className="px-3 py-2 font-medium">Customer</th><th className="px-3 py-2 font-medium">Request</th>
                <th className="px-3 py-2 font-medium">Due</th><th className="px-3 py-2 text-right font-medium">Outstanding</th></tr></thead>
              <tbody>{data.overdue.map((i) => (
                <tr key={i.id} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="px-3 py-1.5 font-mono text-xs">{i.number}</td><td className="px-3 py-1.5">{i.customer}</td>
                  <td className="px-3 py-1.5"><Link className="text-primary hover:underline" href={`/work/requests/${i.request_id}`}>{i.request_number}</Link></td>
                  <td className="px-3 py-1.5 text-[var(--tone-danger-fg)]">{date(i.due_date)}</td><td className="px-3 py-1.5 text-right tabular">{money(i.outstanding)}</td>
                </tr>))}</tbody>
            </table>
          </div>
        ) : <p className="text-xs text-muted-foreground">No overdue invoices.</p>}
      </section>
    </>
  );
}
