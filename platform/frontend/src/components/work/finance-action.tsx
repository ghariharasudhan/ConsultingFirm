"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { useState } from "react";
import { FileDrop } from "@/components/shared/file-drop";
import { Facts, Field, FormSection } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { SourceSelect } from "@/components/work/customer-drawer";
import { useAction } from "@/hooks/use-action";
import { api, fileUrl, formData } from "@/lib/api";
import { date, money, PAY_MODES } from "@/lib/format";
import type { AdminService, Payment, StaffRequest } from "@/lib/types";

const TITLE: Record<string, string> = { estimate: "Estimate", advance: "Advance payment", pre_delivery: "Pre-delivery payment", final_payment: "Final payment" };
const today = () => new Date().toISOString().slice(0, 10);

/** Where the request goes once Finance is done with this step (same rule as the server). */
function nextStatus(r: StaffRequest): string {
  const code = r.status.code === "final_payment" ? "completed" : r.status.code === "estimate" && r.uses.advance ? "advance" : "in_progress";
  return r.path.find((p) => p.code === code)?.name ?? "the next step";
}

/** What Finance does now on a request in a payment status. */
export function FinanceAction({ r }: { r: StaffRequest }) {
  const p = r.payments.find((x) => x.id === r.current_payment_id);
  if (!TITLE[r.status.code]) return null;
  if (!p) return <AskAmount r={r} />;
  if (p.state === "reported") return <Acknowledge r={r} p={p} />;
  return <WaitingForCustomer r={r} p={p} />;
}

/** Nothing sent yet: the estimate, or the amount to pay. The service's fees are beside it to start from. */
function AskAmount({ r }: { r: StaffRequest }) {
  const estimate = r.status.code === "estimate";
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const { data: service } = useQuery({ queryKey: ["admin", "service", r.service_id], queryFn: () => api.get<AdminService>(`/admin/services/${r.service_id}`) });
  const send = useAction(() => api.post(`/work/requests/${r.id}/payments/request`, { amount, note: note.trim() || null }), { success: estimate ? "Estimate sent to the customer" : "Payment requested" });
  const fees = service?.fees.filter((f) => f.kind === "professional" || f.kind === "government") ?? [];
  const approved = r.payments.find((x) => x.stage === "estimate" && x.state === "confirmed");
  const add = (label: string, value: string) => {
    setAmount((a) => String(Math.round((Number(a || 0) + Number(value)) * 100) / 100));
    setNote((n) => (n ? `${n} + ${label}` : label).slice(0, 500));
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
      <FormSection title={estimate ? "Send the estimate" : `Request the ${TITLE[r.status.code].toLowerCase()}`}
        note={estimate ? "The customer approves the amount in the portal. No money is due at this step." : "The customer is emailed, pays, and records the payment in the portal."}>
        <Field label={estimate ? "Estimated amount (₹)" : "Amount to pay (₹)"} required hint={!estimate && approved ? `Approved estimate: ${money(approved.amount)}` : undefined}>
          <Input type="number" min="1" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus className="text-lg font-semibold md:text-lg" /></Field>
        <Field label="Note to the customer" hint="What the amount covers"><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
        {fees.length > 0 && (
          <div className="sm:col-span-2">
            <div className="text-sm font-bold tracking-wide">Fees set on this service</div>
            <ul className="mt-1.5 divide-y rounded-lg border">
              {fees.map((f, i) => (
                <li key={i} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1">{f.label}<span className="block text-xs text-muted-foreground">{[f.kind === "government" ? "Government fee" : "Our fee", f.unit, f.note].filter(Boolean).join(" · ")}</span></span>
                  <span className="font-medium tabular">{f.amount_min ? `${money(f.amount_min)}${f.amount_max ? ` – ${money(f.amount_max)}` : ""}` : "On request"}</span>
                  {f.amount_min && <Button type="button" size="sm" variant="outline" onClick={() => add(f.label, f.amount_min!)}><Plus /> Add</Button>}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit" disabled={send.isPending || !Number(amount)}>{send.isPending && <Loader2 className="animate-spin" />} {estimate ? "Send estimate" : "Request payment"}</Button>
        </div>
      </FormSection>
    </form>
  );
}

/** The customer recorded a payment: check the bank, then acknowledge or send it back. */
function Acknowledge({ r, p }: { r: StaffRequest; p: Payment }) {
  const [reason, setReason] = useState("");
  const base = `/work/requests/${r.id}/payments`;
  const confirm = useAction(() => api.post(`${base}/confirm`), { success: `Payment acknowledged. Moved to ${nextStatus(r)}.` });
  const back = useAction(() => api.post(`${base}/return`, { note: reason }), { success: "Sent back to the customer" });
  return (
    <FormSection title="Acknowledge the payment" note="Find it in the bank first. The customer is emailed that we received it.">
      <Facts className="sm:col-span-2 sm:grid-cols-4" items={[["Amount", <span key="a" className="text-lg font-semibold">{money(p.amount)}</span>], ["Paid by", p.mode_label], ["Reference", p.reference], ["Paid on", date(p.paid_on)]]} />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        {p.proof_file_id ? <a href={fileUrl(p.proof_file_id)} target="_blank" rel="noreferrer" className="text-sm font-medium text-link hover:underline">View proof</a> : <span className="text-sm text-muted-foreground">No proof attached</span>}
        <Button className="ml-auto" disabled={confirm.isPending} onClick={() => confirm.mutate()}>Acknowledge and move to {nextStatus(r)}</Button>
      </div>
      <div className="flex flex-wrap items-end gap-2 border-t border-line-soft pt-4 sm:col-span-2">
        <Field label="Not in the bank?" className="min-w-60 flex-1"><Input value={reason} maxLength={500} placeholder="Tell the customer why" onChange={(e) => setReason(e.target.value)} /></Field>
        <Button variant="outline" disabled={reason.trim().length < 3 || back.isPending} onClick={() => back.mutate()}>Send back</Button>
      </div>
    </FormSection>
  );
}

/** Sent, and the customer has not answered in the portal. If they told us another way, Finance records it and moves on. */
function WaitingForCustomer({ r, p }: { r: StaffRequest; p: Payment }) {
  const estimate = p.stage === "estimate";
  const [source, setSource] = useState("");
  const [f, setF] = useState({ mode: "bank_transfer", reference: "", paid_on: today() });
  const [proof, setProof] = useState<File | null>(null);
  const save = useAction(() => (estimate ? api.post(`/work/requests/${r.id}/estimate/approved`, { source })
    : api.form(`/work/requests/${r.id}/payments/record`, formData({ ...f, source, proof }))), { success: `Moved to ${nextStatus(r)}` });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <FormSection title={estimate ? "Customer approved it another way?" : "Customer paid and told us another way?"}
        note={estimate ? "Record the approval to move the request on. The customer gets an email confirming it." : "Once you see it in the bank, record it here to move the request on. The customer is emailed that we received it."}>
        <Field label="They told us by" required><SourceSelect value={source} onChange={(e) => setSource(e.target.value)} required /></Field>
        {!estimate && <>
          <Field label="How they paid" required><NativeSelect value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}>{PAY_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NativeSelect></Field>
          <Field label={f.mode === "cheque" ? "Cheque number" : f.mode === "upi" ? "UPI reference" : "UTR number"} required><Input value={f.reference} maxLength={100} onChange={(e) => setF({ ...f, reference: e.target.value })} required /></Field>
          <Field label="Paid on" required><Input type="date" value={f.paid_on} max={today()} onChange={(e) => setF({ ...f, paid_on: e.target.value })} required /></Field>
          <FileDrop compact label={proof ? `Proof: ${proof.name}` : "Attach proof (optional)"} className="w-auto justify-self-start" onFiles={(x) => setProof(x[0])} />
        </>}
        <div className={estimate ? "flex justify-end self-end" : "flex justify-end"}>
          <Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="animate-spin" />} {estimate ? "Record approval" : "Acknowledge"} and move to {nextStatus(r)}</Button>
        </div>
      </FormSection>
    </form>
  );
}
