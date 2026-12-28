import { Chip } from "@/components/shared/bits";
import { date, money, shortDate, STAGE_LABEL } from "@/lib/format";
import type { Payment } from "@/lib/types";

function stateLabel(p: Payment): string {
  const estimate = p.stage === "estimate";
  if (p.state === "confirmed") return `${estimate ? "Approved" : "Confirmed"} ${shortDate(p.confirmed_at)}`;
  if (p.state === "reported") return "Payment Made";
  return estimate ? "Awaiting approval" : "Payment Requested";
}

/** The estimate and payments of a request, oldest first. Finance acts on them in its own screen. */
export function PaymentList({ payments }: { payments: Payment[] }) {
  if (!payments.length) return <p className="text-sm text-muted-foreground">Nothing sent to the customer yet.</p>;
  return (
    <ul className="divide-y text-sm">
      {payments.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0">
          <span className="w-32 font-medium">{STAGE_LABEL[p.stage]}</span>
          <span className="font-semibold tabular">{money(p.amount)}</span>
          <span className="flex-1 text-muted-foreground">{p.reference ? `${p.mode_label} ${p.reference} · paid ${date(p.paid_on)}` : p.note}</span>
          <Chip tone={p.state === "confirmed" ? "success" : p.state === "reported" ? "info" : "danger"}>{stateLabel(p)}</Chip>
        </li>
      ))}
    </ul>
  );
}
