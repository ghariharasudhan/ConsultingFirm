"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { FileDrop } from "@/components/shared/file-drop";
import { Field } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useAction } from "@/hooks/use-action";
import { api, formData } from "@/lib/api";
import { money } from "@/lib/format";
import type { Payment } from "@/lib/types";

const MODES = [["bank_transfer", "Bank transfer (UTR)"], ["upi", "UPI"], ["cheque", "Cheque"]];
const today = () => new Date().toISOString().slice(0, 10);

/** "Payment made": the customer records how they paid. Finance then confirms it. */
export function PayForm({ requestId, payment }: { requestId: string; payment: Payment }) {
  const [mode, setMode] = useState("bank_transfer");
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(today());
  const [proof, setProof] = useState<File | null>(null);
  const report = useAction(() => api.form(`/portal/requests/${requestId}/payments/report`,
    formData({ mode, reference, paid_on: paidOn, proof })), { success: "Thank you. We will confirm your payment shortly." });
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); report.mutate(); }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-2xl font-semibold tabular">{money(payment.amount)}</div>
        {payment.note && <div className="text-sm text-muted-foreground">{payment.note}</div>}
      </div>
      {payment.returned_note && <p className="rounded-lg tone-danger px-3 py-2 text-sm">We could not find your earlier payment: {payment.returned_note}</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="How you paid">
          <NativeSelect value={mode} onChange={(e) => setMode(e.target.value)}>
            {MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </NativeSelect>
        </Field>
        <Field label={mode === "cheque" ? "Cheque number" : mode === "upi" ? "UPI reference" : "UTR number"} required>
          <Input value={reference} onChange={(e) => setReference(e.target.value)} required maxLength={100} />
        </Field>
        <Field label="Paid on" required>
          <Input type="date" value={paidOn} max={today()} onChange={(e) => setPaidOn(e.target.value)} required />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <FileDrop compact label={proof ? `Proof: ${proof.name}` : "Attach proof (optional)"} className="w-auto" onFiles={(f) => setProof(f[0])} />
        <Button type="submit" className="ml-auto" disabled={report.isPending || !reference.trim()}>
          {report.isPending && <Loader2 className="animate-spin" />} Payment made
        </Button>
      </div>
    </form>
  );
}
