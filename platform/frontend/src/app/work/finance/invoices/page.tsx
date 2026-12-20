"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Chip, StatusChip } from "@/components/shared/bits";
import { PAYMENT_MODES } from "@/components/portal/pay-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { WorkTitle } from "@/components/work/work-shell";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { date, money } from "@/lib/format";
import type { Invoice } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function InvoicesPage() {
  const [status, setStatus] = useState("open");
  const [q, setQ] = useState("");
  const [record, setRecord] = useState<Invoice | null>(null);
  const [waive, setWaive] = useState<Invoice | null>(null);
  const { data } = useQuery({ queryKey: ["finance", "invoices", status], queryFn: () => api.get<Invoice[]>(`/finance/invoices${status ? `?status=${status}` : ""}`) });
  const rows = (data ?? []).filter((i) => !q || `${i.number} ${i.customer} ${i.request_number}`.toLowerCase().includes(q.toLowerCase()));
  const total = rows.reduce((s, i) => s + Number(i.outstanding), 0);

  return (
    <>
      <WorkTitle title="Invoices" subtitle={data ? `${rows.length} invoices · ${money(total)} outstanding` : undefined} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {[["open", "Open"], ["", "All"], ["paid", "Paid"], ["waived", "Waived"]].map(([v, l]) => (
          <button key={v} onClick={() => setStatus(v)} className={cn("rounded-md border px-2.5 py-1 text-xs", status === v ? "border-primary bg-secondary font-medium" : "bg-card hover:bg-muted")}>{l}</button>
        ))}
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by number or customer" className="h-8 w-64 text-[13px]" />
      </div>
      {!data ? <Skeleton className="h-64" /> : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-[13px]">
            <thead className="border-b bg-muted/50 text-left text-[11.5px] text-muted-foreground"><tr>
              {["Invoice", "Date", "Customer", "Request", "Description", "Taxable", "GST", "Total", "Outstanding", "Due", "Status", ""].map((h) => (
                <th key={h} className={cn("px-3 py-2 font-medium whitespace-nowrap", ["Taxable", "GST", "Total", "Outstanding"].includes(h) && "text-right")}>{h}</th>))}
            </tr></thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.id} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap">{i.number}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{date(i.invoice_date)}</td>
                  <td className="px-3 py-1.5 font-medium whitespace-nowrap">{i.customer}</td>
                  <td className="px-3 py-1.5"><Link className="font-mono text-xs text-primary hover:underline" href={`/work/requests/${i.request_id}`}>{i.request_number}</Link></td>
                  <td className="max-w-[220px] truncate px-3 py-1.5 text-muted-foreground">{i.description}</td>
                  <td className="px-3 py-1.5 text-right tabular">{money(i.base_amount)}</td>
                  <td className="px-3 py-1.5 text-right tabular" title={Number(i.igst) ? "IGST" : "CGST + SGST"}>{money(Number(i.cgst) + Number(i.sgst) + Number(i.igst))}<span className="ml-1 text-[10px] text-muted-foreground">{Number(i.igst) ? "I" : "C+S"}</span></td>
                  <td className="px-3 py-1.5 text-right tabular">{money(i.total)}</td>
                  <td className="px-3 py-1.5 text-right font-medium tabular">{money(i.outstanding)}</td>
                  <td className={cn("px-3 py-1.5 whitespace-nowrap", i.overdue && "text-[var(--tone-danger-fg)]")}>{date(i.due_date)}</td>
                  <td className="px-3 py-1.5">{i.overdue ? <Chip tone="danger">Overdue</Chip> : <StatusChip value={i.status} />}</td>
                  <td className="px-3 py-1.5 text-right whitespace-nowrap">
                    {Number(i.outstanding) > 0 && <>
                      <Button size="xs" variant="outline" onClick={() => setRecord(i)}>Record payment</Button>
                      <Button size="xs" variant="ghost" onClick={() => setWaive(i)}>Waive</Button>
                    </>}
                  </td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={12} className="p-6 text-center text-xs text-muted-foreground">No invoices.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {record && <RecordDialog inv={record} onClose={() => setRecord(null)} />}
      {waive && <WaiveDialog inv={waive} onClose={() => setWaive(null)} />}
    </>
  );
}

function RecordDialog({ inv, onClose }: { inv: Invoice; onClose: () => void }) {
  const [amount, setAmount] = useState(inv.outstanding);
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState("bank_transfer");
  const [reference, setReference] = useState("");
  const save = useAction(() => api.post(`/finance/invoices/${inv.id}/payments`, { amount, paid_on: paidOn, mode, reference: reference || null }), { success: "Payment recorded", onDone: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle className="text-base">Record payment · {inv.number}</DialogTitle></DialogHeader>
        <div className="grid gap-3 text-[13px]">
          <div className="grid grid-cols-2 gap-2">
            <div><Label className="text-xs">Amount</Label><Input value={amount} onChange={(e) => setAmount(e.target.value)} className="h-8" /></div>
            <div><Label className="text-xs">Received on</Label><Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className="h-8" /></div>
          </div>
          <div><Label className="text-xs">Mode</Label>
            <select value={mode} onChange={(e) => setMode(e.target.value)} className="h-8 w-full rounded-md border bg-card px-2">{PAYMENT_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div><Label className="text-xs">Reference / UTR</Label><Input value={reference} onChange={(e) => setReference(e.target.value)} className="h-8" /></div>
          <Button disabled={save.isPending || !(Number(amount) > 0)} onClick={() => save.mutate()}>Record payment</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function WaiveDialog({ inv, onClose }: { inv: Invoice; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const save = useAction(() => api.post(`/finance/invoices/${inv.id}/waive`, { reason }), { success: "Invoice waived", onDone: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle className="text-base">Waive {inv.number} ({money(inv.outstanding)})?</DialogTitle></DialogHeader>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (recorded in the audit log)" className="h-8" />
        <Button variant="destructive" disabled={reason.trim().length < 3 || save.isPending} onClick={() => save.mutate()}>Waive invoice</Button>
      </DialogContent>
    </Dialog>
  );
}
