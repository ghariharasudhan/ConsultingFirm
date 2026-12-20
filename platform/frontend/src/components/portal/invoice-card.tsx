import { Chip } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { date, money } from "@/lib/format";
import type { Invoice } from "@/lib/types";
import { PayDialog } from "./pay-dialog";

const STATUS = {
  issued: ["To pay", "action"], partially_paid: ["Part paid", "action"], paid: ["Paid", "success"],
  waived: ["Waived", "muted"], cancelled: ["Cancelled", "muted"],
} as const;

export function InvoiceCard({ inv, showRequest }: { inv: Invoice; showRequest?: boolean }) {
  const [text, tone] = STATUS[inv.status];
  const awaiting = inv.payments.some((p) => p.status === "submitted");
  const open = Number(inv.outstanding) > 0;
  return (
    <div className="rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-semibold">{inv.number}</span>
            <Chip tone={inv.overdue ? "danger" : tone}>{inv.overdue ? "Overdue" : text}</Chip>
          </div>
          <div className="mt-0.5 text-sm text-muted-foreground">
            {inv.description}{showRequest && inv.request_number ? ` · ${inv.request_number}` : ""}
          </div>
          <div className="mt-0.5 text-sm text-muted-foreground">Issued {date(inv.invoice_date)} · due {date(inv.due_date)}</div>
        </div>
        <div className="text-right">
          <div className="text-xl font-semibold tabular">{money(inv.total)}</div>
          {inv.status === "partially_paid" && <div className="text-sm text-muted-foreground">{money(inv.outstanding)} left</div>}
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Breakdown</summary>
        <dl className="mt-2 grid max-w-xs grid-cols-2 gap-y-1 tabular">
          <dt className="text-muted-foreground">Fees</dt><dd className="text-right">{money(inv.base_amount)}</dd>
          {Number(inv.igst) > 0 ? (<><dt className="text-muted-foreground">IGST {inv.tax_rate}%</dt><dd className="text-right">{money(inv.igst)}</dd></>) : (
            <><dt className="text-muted-foreground">CGST</dt><dd className="text-right">{money(inv.cgst)}</dd>
              <dt className="text-muted-foreground">SGST</dt><dd className="text-right">{money(inv.sgst)}</dd></>)}
          <dt className="font-medium">Total</dt><dd className="text-right font-medium">{money(inv.total)}</dd>
        </dl>
      </details>
      {inv.payments.length > 0 && (
        <ul className="mt-3 space-y-1 border-t pt-3 text-sm">
          {inv.payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>{money(p.amount)} on {date(p.paid_on)}{p.reference ? ` · ${p.reference}` : ""}</span>
              <Chip tone={p.status === "verified" ? "success" : p.status === "rejected" ? "danger" : "info"}>
                {p.status === "verified" ? "Confirmed" : p.status === "rejected" ? `Not accepted${p.note ? `: ${p.note}` : ""}` : "Being checked"}
              </Chip>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="mt-4 flex items-center justify-end gap-3">
          {awaiting && <span className="text-sm text-muted-foreground">We&apos;re confirming your payment</span>}
          <PayDialog invoice={inv}>
            <Button variant={awaiting ? "outline" : "default"} className="h-10 rounded-xl px-5">{awaiting ? "Add another payment" : "I've paid this"}</Button>
          </PayDialog>
        </div>
      )}
    </div>
  );
}
