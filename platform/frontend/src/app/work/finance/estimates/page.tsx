"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { StatusChip } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { WorkTitle } from "@/components/work/work-shell";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { money, relative } from "@/lib/format";
import type { StaffRow } from "@/lib/types";
import { cn } from "@/lib/utils";

const TABS = [["todo", "To prepare"], ["sent", "With customer"], ["approved", "Approved"]] as const;

export default function EstimatesPage() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("todo");
  const [editing, setEditing] = useState<string | null>(null);
  const { data } = useQuery({ queryKey: ["finance", "estimates"], queryFn: () => api.get<StaffRow[]>("/finance/estimates") });
  const groups = {
    todo: (data ?? []).filter((r) => ["estimate_pending", "estimate_rejected"].includes(r.commercial_status)),
    sent: (data ?? []).filter((r) => r.commercial_status === "estimate_sent"),
    approved: (data ?? []).filter((r) => r.commercial_status === "estimate_approved"),
  };
  return (
    <>
      <WorkTitle title="Estimates" subtitle="Services priced by scope need an approved estimate before work starts." />
      <div className="mb-3 flex gap-1">
        {TABS.map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("rounded-md border px-2.5 py-1 text-xs", tab === k ? "border-primary bg-secondary font-medium" : "bg-card hover:bg-muted")}>
            {l} <span className="text-muted-foreground">{groups[k].length}</span>
          </button>
        ))}
      </div>
      {!data ? <Skeleton className="h-64" /> : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <table className="w-full text-[13px]">
            <thead className="border-b bg-muted/50 text-left text-[11.5px] text-muted-foreground"><tr>
              <th className="px-3 py-2 font-medium">Request</th><th className="px-3 py-2 font-medium">Customer</th><th className="px-3 py-2 font-medium">Service</th>
              <th className="px-3 py-2 font-medium">Assignee</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 text-right font-medium">Latest estimate</th><th /></tr></thead>
            <tbody>
              {groups[tab].map((r) => (
                <>
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="px-3 py-1.5"><Link href={`/work/requests/${r.id}`} className="font-mono text-xs text-primary hover:underline">{r.number}</Link></td>
                    <td className="px-3 py-1.5 font-medium">{r.customer}</td><td className="px-3 py-1.5">{r.service}{r.financial_year ? ` · ${r.financial_year}` : ""}</td>
                    <td className="px-3 py-1.5">{r.assignee ?? <span className="text-muted-foreground">Unassigned</span>}</td>
                    <td className="px-3 py-1.5"><StatusChip value={r.commercial_status} />
                      {r.estimate?.rejection_reason && <div className="mt-0.5 max-w-xs truncate text-[11px] text-muted-foreground" title={r.estimate.rejection_reason}>“{r.estimate.rejection_reason}”</div>}</td>
                    <td className="px-3 py-1.5 text-right tabular">{r.estimate ? <>{money(r.estimate.total)} <span className="text-[11px] text-muted-foreground">r{r.estimate.revision} · {relative(r.estimate.sent_at ?? r.estimate.created_at)}</span></> : "—"}</td>
                    <td className="px-3 py-1.5 text-right">{tab === "todo" && <Button size="xs" onClick={() => setEditing(editing === r.id ? null : r.id)}>{r.estimate ? "Revise" : "Prepare"}</Button>}</td>
                  </tr>
                  {editing === r.id && <tr key={`${r.id}-f`}><td colSpan={7} className="bg-muted/40 p-3"><QuickEstimate r={r} onDone={() => setEditing(null)} /></td></tr>}
                </>
              ))}
              {!groups[tab].length && <tr><td colSpan={7} className="p-6 text-center text-xs text-muted-foreground">Nothing here.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function QuickEstimate({ r, onDone }: { r: StaffRow; onDone: () => void }) {
  const [amount, setAmount] = useState(r.estimate?.amount ?? "");
  const [discount, setDiscount] = useState("0");
  const [notes, setNotes] = useState(r.estimate?.scope_notes ?? "");
  const send = useAction(() => api.post(`/work/requests/${r.id}/estimates`, { amount, discount: discount || "0", scope_notes: notes || null, send: true }),
    { success: "Estimate sent", onDone });
  return (
    <div className="grid gap-2 sm:grid-cols-[140px_120px_1fr_auto]">
      <Input placeholder="Fees ₹" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-8" autoFocus />
      <Input placeholder="Discount ₹" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} className="h-8" />
      <Textarea rows={1} placeholder="Scope and assumptions (customer sees this)" value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-8" />
      <Button size="sm" disabled={!(Number(amount) > 0) || send.isPending} onClick={() => send.mutate()}>Send · {amount ? money((Number(amount) - Number(discount || 0)) * 1.18) : "—"}</Button>
    </div>
  );
}
