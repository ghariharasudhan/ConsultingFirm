"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { KeyHints, RequestTable } from "@/components/work/request-table";
import { WorkTitle } from "@/components/work/work-shell";
import { api } from "@/lib/api";
import type { StaffRow } from "@/lib/types";
import { cn } from "@/lib/utils";

const FILTERS: [string, string, (r: StaffRow) => boolean][] = [
  ["all", "All", () => true],
  ["overdue", "Overdue", (r) => r.sla.state === "breached"],
  ["waiting", "Waiting on customer", (r) => r.open_queries > 0 || r.commercial_status === "estimate_sent" || r.docs_pending > 0],
  ["returned", "Returned", (r) => r.review_status === "returned"],
  ["review", "With reviewer", (r) => r.review_status === "pending"],
];

export default function MyWorkPage() {
  const [done, setDone] = useState(false);
  const [f, setF] = useState("all");
  const { data } = useQuery({ queryKey: ["work", "my", done], queryFn: () => api.get<StaffRow[]>(`/work/my?include_done=${done}`) });
  const test = FILTERS.find((x) => x[0] === f)![2];
  const rows = (data ?? []).filter(test);
  return (
    <>
      <WorkTitle title="My work" subtitle="Requests assigned to you, ordered by SLA due date."
        actions={
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} /> Include delivered
          </label>
        } />
      <div className="mb-3 flex flex-wrap gap-1">
        {FILTERS.map(([k, l, t]) => (
          <button key={k} onClick={() => setF(k)}
            className={cn("rounded-md border px-2.5 py-1 text-xs", f === k ? "border-primary bg-secondary font-medium" : "bg-card hover:bg-muted")}>
            {l} <span className="text-muted-foreground tabular">{(data ?? []).filter(t).length}</span>
          </button>
        ))}
      </div>
      {!data ? <Skeleton className="h-64" /> : (
        <>
          <RequestTable rows={rows} autoFocus cols={["number", "customer", "service", "status", "step", "flags", "payment", "sla"]} empty="Nothing matches." />
          <KeyHints hints={[["j/k", "move"], ["Enter", "open"], ["Ctrl K", "find any request"]]} />
        </>
      )}
    </>
  );
}
