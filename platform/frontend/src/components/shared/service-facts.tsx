import { money } from "@/lib/format";
import type { Fee } from "@/lib/types";

const FEE_KIND: Record<Fee["kind"], string> = {
  professional: "Our fees", government: "Government fees", late_fee: "Late fees and penalties", requirement: "Capital and deposits needed",
};

function amount(f: Fee): string {
  if (f.amount_min === null) return "On request";
  if (f.kind !== "late_fee" && Number(f.amount_min) === 0) return "Nil";
  return f.amount_max === null ? money(f.amount_min) : `${money(f.amount_min)} – ${money(f.amount_max)}`;
}

export function Fees({ fees }: { fees: Fee[] }) {
  const kinds = (Object.keys(FEE_KIND) as Fee["kind"][]).filter((k) => fees.some((f) => f.kind === k));
  return (
    <div className="space-y-5">
      {kinds.map((k) => (
        <div key={k}>
          <h3 className="text-sm font-semibold">{FEE_KIND[k]}</h3>
          <dl className="mt-1 divide-y text-sm">
            {fees.filter((f) => f.kind === k).map((f, i) => (
              <div key={i} className="flex items-start justify-between gap-4 py-2">
                <dt className="text-ink-body">{f.label}{f.note && f.note !== "On request" && <span className="block text-xs text-muted-foreground">{f.note}</span>}</dt>
                <dd className="shrink-0 text-right font-medium tabular">{amount(f)}{f.unit && <span className="block text-xs font-normal text-muted-foreground">{f.unit}</span>}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}

export function Lines({ items }: { items: string[] }) {
  return <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-body">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}
