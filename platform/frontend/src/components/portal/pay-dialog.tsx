"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { FileDrop } from "@/components/shared/file-drop";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, errorMessage } from "@/lib/api";
import { money } from "@/lib/format";
import type { Invoice } from "@/lib/types";

export const PAYMENT_MODES = [["bank_transfer", "Bank transfer (NEFT/RTGS/IMPS)"], ["upi", "UPI"], ["cheque", "Cheque"], ["card", "Card"], ["cash", "Cash"]];

/** Customer records a payment they made and attaches proof; finance verifies it. */
export function PayDialog({ invoice, children }: { invoice: Invoice; children: React.ReactNode }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(invoice.outstanding);
  const [mode, setMode] = useState("bank_transfer");
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const submit = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append("amount", amount);
      fd.append("paid_on", paidOn);
      fd.append("mode", mode);
      if (reference) fd.append("reference", reference);
      if (proof) fd.append("proof", proof);
      return api.form(`/portal/invoices/${invoice.id}/payments`, fd);
    },
    onSuccess: () => { toast.success("Thanks! We'll confirm your payment shortly."); setOpen(false); qc.invalidateQueries(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tell us about your payment</DialogTitle>
          <DialogDescription>Invoice {invoice.number} · {money(invoice.outstanding)} outstanding</DialogDescription>
        </DialogHeader>
        <div className="rounded-xl bg-muted p-3 text-sm">
          <div className="font-medium">Pay by bank transfer or UPI</div>
          <div className="mt-1 text-muted-foreground">Use invoice number <strong className="text-foreground">{invoice.number}</strong> as the reference. Bank details are on the invoice.</div>
        </div>
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="amt">Amount paid</Label>
              <Input id="amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-10" /></div>
            <div className="space-y-1.5"><Label htmlFor="on">Paid on</Label>
              <Input id="on" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className="h-10" /></div>
          </div>
          <div className="space-y-1.5"><Label>Payment method</Label>
            <Select value={mode} onValueChange={setMode}>
              <SelectTrigger className="h-10 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{PAYMENT_MODES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select></div>
          <div className="space-y-1.5"><Label htmlFor="ref">Transaction / UTR number</Label>
            <Input id="ref" value={reference} onChange={(e) => setReference(e.target.value)} className="h-10" /></div>
          <div className="space-y-1.5"><Label>Payment receipt or screenshot</Label>
            {proof ? (
              <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">{proof.name}
                <button className="text-xs text-primary" onClick={() => setProof(null)}>Change</button></div>
            ) : <FileDrop compact onFiles={(f) => setProof(f[0])} label="Attach receipt" />}
          </div>
        </div>
        <Button className="h-11 rounded-xl" onClick={() => submit.mutate()} disabled={submit.isPending || !amount}>
          {submit.isPending ? <Loader2 className="animate-spin" /> : "Submit payment details"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
