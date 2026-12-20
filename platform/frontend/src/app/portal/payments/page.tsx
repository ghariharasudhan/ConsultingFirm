"use client";

import { useQuery } from "@tanstack/react-query";
import { Receipt } from "lucide-react";
import { InvoiceCard } from "@/components/portal/invoice-card";
import { PageTitle } from "@/components/portal/portal-shell";
import { Empty } from "@/components/shared/bits";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import type { Invoice } from "@/lib/types";

export default function PaymentsPage() {
  const { data, isLoading } = useQuery({ queryKey: ["portal", "invoices"], queryFn: () => api.get<Invoice[]>("/portal/invoices") });
  const open = (data ?? []).filter((i) => Number(i.outstanding) > 0);
  const settled = (data ?? []).filter((i) => Number(i.outstanding) === 0);
  const due = open.reduce((s, i) => s + Number(i.outstanding), 0);

  return (
    <>
      <PageTitle title="Payments" subtitle={data ? (due ? `${money(due)} outstanding across ${open.length} invoice${open.length > 1 ? "s" : ""}` : "You're all paid up.") : undefined} />
      {isLoading ? <Skeleton className="h-40 rounded-2xl" /> : !data?.length ? (
        <Empty icon={Receipt} title="No invoices yet">Invoices for your requests will appear here.</Empty>
      ) : (
        <div className="space-y-10">
          {open.length > 0 && (
            <section><h2 className="mb-4 font-semibold">To pay</h2><div className="space-y-4">{open.map((i) => <InvoiceCard key={i.id} inv={i} showRequest />)}</div></section>
          )}
          {settled.length > 0 && (
            <section><h2 className="mb-4 font-semibold">History</h2><div className="space-y-4">{settled.map((i) => <InvoiceCard key={i.id} inv={i} showRequest />)}</div></section>
          )}
        </div>
      )}
    </>
  );
}
