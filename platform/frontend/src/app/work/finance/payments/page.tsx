"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, FileText, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Empty } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { WorkTitle } from "@/components/work/work-shell";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { date, modeLabel, money, relative } from "@/lib/format";
import type { FileRef } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Proof {
  id: string; amount: string; paid_on: string; mode: string; reference: string | null; status: string; submitted_at: string;
  proof: FileRef | null; invoice_id: string; invoice_number: string; invoice_total: string; invoice_outstanding: string;
  customer: string; request_number: string; request_id: string;
}

export default function PaymentsToVerify() {
  const [status, setStatus] = useState("submitted");
  const [active, setActive] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const { data } = useQuery({ queryKey: ["finance", "payments", status], queryFn: () => api.get<Proof[]>(`/finance/payments?status=${status}`) });
  const decide = useAction(({ id, ok }: { id: string; ok: boolean }) => api.post(`/finance/payments/${id}/${ok ? "verify" : "reject"}`, { note: note || null }),
    { success: "Saved", onDone: () => { setNote(""); setActive(null); } });
  const current = data?.find((p) => p.id === active) ?? data?.[0];

  return (
    <>
      <WorkTitle title="Payments to verify" subtitle="Check each customer-submitted payment against the bank statement before confirming."
        actions={<div className="flex gap-1">{[["submitted", "To verify"], ["verified", "Verified"], ["rejected", "Rejected"]].map(([v, l]) => (
          <button key={v} onClick={() => { setStatus(v); setActive(null); }} className={cn("rounded-md border px-2.5 py-1 text-xs", status === v ? "border-primary bg-secondary font-medium" : "bg-card hover:bg-muted")}>{l}</button>))}</div>} />
      {!data ? <Skeleton className="h-64" /> : !data.length ? <Empty title="Nothing to verify" className="bg-card" /> : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <ul className="overflow-hidden rounded-lg border bg-card">
            {data.map((p) => (
              <li key={p.id}>
                <button onClick={() => setActive(p.id)} className={cn("flex w-full items-center gap-3 border-b px-3 py-2 text-left text-[13px] last:border-0", current?.id === p.id ? "bg-accent/60" : "hover:bg-muted/50")}>
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.customer}</span>
                    <span className="text-xs text-muted-foreground">{p.invoice_number} · {modeLabel(p.mode)} · {relative(p.submitted_at)}</span></span>
                  <span className="font-semibold tabular">{money(p.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
          {current && (
            <section className="rounded-lg border bg-card p-4 text-[13px]">
              <div className="flex items-start justify-between">
                <div><div className="text-xs text-muted-foreground">Payment from</div><div className="text-base font-semibold">{current.customer}</div></div>
                <div className="text-right"><div className="text-2xl font-semibold tabular">{money(current.amount)}</div>
                  <div className="text-xs text-muted-foreground">of {money(current.invoice_outstanding)} outstanding</div></div>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
                <Field k="Invoice" v={current.invoice_number} /><Field k="Invoice total" v={money(current.invoice_total)} />
                <Field k="Paid on" v={date(current.paid_on)} /><Field k="Mode" v={modeLabel(current.mode)} />
                <Field k="Reference / UTR" v={current.reference ?? "—"} />
                <div><dt className="text-xs text-muted-foreground">Request</dt><dd><Link href={`/work/requests/${current.request_id}`} className="font-mono text-xs text-primary hover:underline">{current.request_number}</Link></dd></div>
              </dl>
              <div className="mt-4">
                {current.proof ? (
                  <a href={current.proof.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-md border px-3 py-2 text-primary hover:bg-muted/50"><FileText className="size-4" /> {current.proof.filename}</a>
                ) : <p className="text-xs text-muted-foreground">No receipt attached.</p>}
              </div>
              {status === "submitted" && (
                <div className="mt-4 space-y-2 border-t pt-4">
                  <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (required to reject – the customer sees it)" className="h-8" />
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="destructive" disabled={!note.trim() || decide.isPending} onClick={() => decide.mutate({ id: current.id, ok: false })}><X /> Reject</Button>
                    <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: current.id, ok: true })}><Check /> Confirm received</Button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </>
  );
}

function Field({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-xs text-muted-foreground">{k}</dt><dd>{v}</dd></div>;
}
