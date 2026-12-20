"use client";

import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { RequestTable } from "@/components/work/request-table";
import { WorkTitle } from "@/components/work/work-shell";
import { api } from "@/lib/api";
import type { StaffRow } from "@/lib/types";

const STATUSES = [["open", "Open"], ["", "Any status"], ["submitted", "In queue"], ["in_progress", "In progress"], ["delivered", "Delivered"], ["closed", "Closed"], ["cancelled", "Cancelled"]];
const SLAS = [["", "Any SLA"], ["breached", "Breached"], ["at_risk", "At risk"], ["on_track", "On track"]];

export default function AllRequests() {
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [status, setStatus] = useState("open");
  const [sla, setSla] = useState("");
  useEffect(() => { const t = setTimeout(() => setDq(q), 250); return () => clearTimeout(t); }, [q]);
  const params = new URLSearchParams({ ...(dq && { q: dq }), ...(status && { status }), ...(sla && { sla }) });
  const { data } = useQuery({ queryKey: ["work", "requests", params.toString()], queryFn: () => api.get<StaffRow[]>(`/work/requests?${params}`) });

  return (
    <>
      <WorkTitle title="All requests" subtitle="Every request you can see across your teams." />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-72">
          <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Number or customer" className="h-8 pl-8 text-[13px]" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 rounded-md border bg-card px-2 text-[13px]" aria-label="Status">
          {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select value={sla} onChange={(e) => setSla(e.target.value)} className="h-8 rounded-md border bg-card px-2 text-[13px]" aria-label="SLA">
          {SLAS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {data && <span className="text-xs text-muted-foreground">{data.length} result{data.length === 1 ? "" : "s"}</span>}
      </div>
      {!data ? <Skeleton className="h-64" /> : (
        <RequestTable rows={data} autoFocus cols={["number", "customer", "service", "team", "status", "assignee", "commercial", "payment", "sla"]} />
      )}
    </>
  );
}
