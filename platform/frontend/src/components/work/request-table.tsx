"use client";

import { AlertTriangle, MessageCircleQuestion } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Empty, SlaBadge, StatusChip } from "@/components/shared/bits";
import { Checkbox } from "@/components/ui/checkbox";
import { shortDate } from "@/lib/format";
import type { StaffRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export type Col = "number" | "customer" | "service" | "team" | "status" | "step" | "assignee" | "sla" | "flags" | "submitted" | "commercial" | "payment" | "review";

const HEAD: Record<Col, string> = {
  number: "Request", customer: "Customer", service: "Service", team: "Team", status: "Status", step: "Current step",
  assignee: "Assignee", sla: "SLA", flags: "", submitted: "Received", commercial: "Commercial", payment: "Payment",
  review: "Review",
};

/**
 * Dense, keyboard-driven request list.
 * j / k or ↑ / ↓ move · Enter opens · `action` key (e.g. "a") runs onKeyAction on the focused row · x toggles selection.
 */
export function RequestTable({ rows, cols, action, onKeyAction, actionKey, selectable, selected, onSelect, empty, autoFocus }: {
  rows: StaffRow[]; cols: Col[]; action?: (r: StaffRow) => React.ReactNode; onKeyAction?: (r: StaffRow) => void;
  actionKey?: string; selectable?: boolean; selected?: Set<string>; onSelect?: (s: Set<string>) => void;
  empty?: string; autoFocus?: boolean;
}) {
  const router = useRouter();
  const [focus, setFocus] = useState(0);
  const ref = useRef<HTMLTableSectionElement>(null);

  useEffect(() => {
    if (!autoFocus) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "j" || e.key === "ArrowDown") { e.preventDefault(); setFocus((f) => Math.min(f + 1, rows.length - 1)); }
      else if (e.key === "k" || e.key === "ArrowUp") { e.preventDefault(); setFocus((f) => Math.max(f - 1, 0)); }
      else if (e.key === "Enter" && rows[focus]) router.push(`/work/requests/${rows[focus].id}`);
      else if (actionKey && e.key === actionKey && rows[focus] && onKeyAction) onKeyAction(rows[focus]);
      else if (selectable && e.key === "x" && rows[focus]) toggle(rows[focus].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>(`[data-row="${focus}"]`)?.scrollIntoView({ block: "nearest" });
  }, [focus]);

  function toggle(id: string) {
    if (!onSelect || !selected) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    onSelect(next);
  }

  if (!rows.length) return <Empty title={empty ?? "Nothing here"} className="bg-card" />;
  const allSelected = !!selected && rows.every((r) => selected.has(r.id));

  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full text-[13px]">
        <thead className="border-b bg-muted/50 text-left text-[11.5px] font-medium text-muted-foreground">
          <tr>
            {selectable && (
              <th className="w-8 px-3 py-2">
                <Checkbox checked={allSelected} aria-label="Select all"
                  onCheckedChange={() => onSelect?.(allSelected ? new Set() : new Set(rows.map((r) => r.id)))} />
              </th>
            )}
            {cols.map((c) => <th key={c} className="px-3 py-2 font-medium whitespace-nowrap">{HEAD[c]}</th>)}
            {action && <th className="px-3 py-2" />}
          </tr>
        </thead>
        <tbody ref={ref}>
          {rows.map((r, i) => (
            <tr key={r.id} data-row={i} onClick={() => router.push(`/work/requests/${r.id}`)} onMouseEnter={() => setFocus(i)}
              className={cn("cursor-pointer border-b last:border-0", autoFocus && i === focus ? "bg-accent/60" : "hover:bg-muted/50",
                selected?.has(r.id) && "bg-secondary/60")}>
              {selectable && (
                <td className="px-3 py-1.5" onClick={(e) => e.stopPropagation()}>
                  <Checkbox checked={selected?.has(r.id)} onCheckedChange={() => toggle(r.id)} aria-label={`Select ${r.number}`} />
                </td>
              )}
              {cols.map((c) => <td key={c} className="px-3 py-1.5 whitespace-nowrap">{cell(c, r)}</td>)}
              {action && <td className="px-3 py-1 text-right" onClick={(e) => e.stopPropagation()}>{action(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function cell(c: Col, r: StaffRow): React.ReactNode {
  switch (c) {
    case "number":
      return (
        <span className="flex items-center gap-1.5 font-mono text-[12px]">
          {r.priority === "urgent" && <AlertTriangle className="size-3.5 text-[var(--tone-danger-fg)]" aria-label="Urgent" />}
          {r.number}
        </span>
      );
    case "customer": return <span className="block max-w-[180px] truncate font-medium">{r.customer}</span>;
    case "service":
      return <span className="block max-w-[220px] truncate">{r.service}{r.financial_year && <span className="text-muted-foreground"> · {r.financial_year}</span>}</span>;
    case "team": return <span className="text-muted-foreground">{r.team}</span>;
    case "status": return <StatusChip value={r.status} />;
    case "step": return <span className="block max-w-[200px] truncate text-muted-foreground">{r.current_step ?? (r.status === "in_progress" ? "All steps done" : "—")}</span>;
    case "assignee": return r.assignee ?? <span className="text-muted-foreground">Unassigned</span>;
    case "sla": return <SlaBadge sla={r.sla} compact />;
    case "submitted": return <span className="text-muted-foreground tabular">{shortDate(r.submitted_at)}</span>;
    case "commercial": return <StatusChip value={r.commercial_status} />;
    case "payment": return <StatusChip value={r.payment_status} />;
    case "review": return <StatusChip value={r.review_status === "not_started" ? null : r.review_status} />;
    case "flags":
      return (
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {r.open_queries > 0 && <span className="flex items-center gap-0.5 text-[var(--tone-action-fg)]" title="Open queries"><MessageCircleQuestion className="size-3.5" />{r.open_queries}</span>}
          {r.docs_pending > 0 && <span title="Documents pending from customer">{r.docs_pending} doc</span>}
          {r.review_status === "returned" && <StatusChip value="returned" />}
          {r.review_status === "pending" && <StatusChip value="pending" />}
        </span>
      );
  }
}

export function KeyHints({ hints }: { hints: [string, string][] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
      {hints.map(([k, l]) => <span key={k}><kbd className="rounded border bg-muted px-1 font-mono">{k}</kbd> {l}</span>)}
    </div>
  );
}
