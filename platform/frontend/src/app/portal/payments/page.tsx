"use client";

import { useQuery } from "@tanstack/react-query";
import { Wallet } from "lucide-react";
import Link from "next/link";
import { PayForm } from "@/components/portal/pay-form";
import { Chip, Empty } from "@/components/shared/bits";
import { Card, PageShell, SectionTitle } from "@/components/shared/kit";
import { ListTable } from "@/components/shared/list-table";
import { api } from "@/lib/api";
import { date, money, STAGE_LABEL } from "@/lib/format";
import type { CustomerPayment } from "@/lib/types";

export default function PortalPayments() {
  const { data = [], isLoading } = useQuery({ queryKey: ["portal", "payments"], queryFn: () => api.get<CustomerPayment[]>("/portal/payments") });
  const due = data.filter((p) => p.state === "requested");
  const total = due.reduce((s, p) => s + Number(p.amount), 0);
  return (
    <PageShell title="Payments" subtitle={due.length ? `${money(total)} due on ${due.length} request${due.length > 1 ? "s" : ""}` : "Nothing due right now."}>
      {due.map((p) => (
        <Card key={p.id} className="mb-4" title={<Link href={`/portal/requests/${p.request.id}`} className="hover:underline">{p.request.service_name}</Link>}
          subtitle={`${p.request.number} · ${STAGE_LABEL[p.stage]} payment · asked ${date(p.requested_at)}`}>
          <PayForm requestId={p.request.id} payment={p} />
        </Card>
      ))}
      <SectionTitle>History</SectionTitle>
      {!isLoading && data.length === 0 ? <Empty icon={Wallet} title="No payments yet" /> : (
        <ListTable rows={data} rowHeight={64}
          head={<><th>Request</th><th>Stage</th><th className="text-right">Amount</th><th>Paid by</th><th>Paid on</th><th>Status</th></>}>
          {(p) => (
              <tr key={p.id}>
                <td><Link href={`/portal/requests/${p.request.id}`} className="font-semibold text-primary hover:underline">{p.request.number}</Link>
                  <div className="text-xs text-muted-foreground">{p.request.service_name}</div></td>
                <td>{STAGE_LABEL[p.stage]}</td>
                <td className="text-right font-semibold tabular">{money(p.amount)}</td>
                <td>{p.mode_label ? `${p.mode_label} · ${p.reference}` : "—"}</td>
                <td className="tabular">{date(p.paid_on)}</td>
                <td><Chip tone={p.state === "confirmed" ? "success" : p.state === "reported" ? "info" : "danger"}>
                  {p.state === "confirmed" ? "Confirmed" : p.state === "reported" ? "Being checked" : "Due"}</Chip></td>
              </tr>
          )}
        </ListTable>
      )}
    </PageShell>
  );
}
