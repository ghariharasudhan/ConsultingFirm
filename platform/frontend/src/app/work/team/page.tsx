"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Stat } from "@/components/shared/bits";
import { Skeleton } from "@/components/ui/skeleton";
import { RequestTable } from "@/components/work/request-table";
import { TeamTabs, useLeadTeam } from "@/components/work/team-picker";
import { WorkTitle } from "@/components/work/work-shell";
import { api } from "@/lib/api";
import type { StaffRow } from "@/lib/types";

interface TeamDash {
  counts: Record<"open" | "unassigned" | "at_risk" | "breached" | "pending_review" | "waiting_customer" | "delivered_7d", number>;
  workload: { id: string; name: string; open: number; breached: number }[];
  by_status: { label: string; count: number }[];
  attention: StaffRow[];
}

export default function TeamDashboard() {
  const [team, setTeam] = useState<string | null>(null);
  const teams = useLeadTeam(team, setTeam);
  const { data } = useQuery({ queryKey: ["work", "team", team], queryFn: () => api.get<TeamDash>(`/work/team/dashboard?team_id=${team}`), enabled: !!team });
  const name = teams.find((t) => t.id === team)?.name;

  if (!data) return <Skeleton className="h-96" />;
  const c = data.counts;
  const max = Math.max(1, ...data.workload.map((w) => w.open));
  const statusTotal = data.by_status.reduce((s, x) => s + x.count, 0) || 1;
  const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

  return (
    <>
      <WorkTitle title={`Team dashboard${name ? ` · ${name}` : ""}`} subtitle="Balance workload and catch SLA risks before they breach."
        actions={<TeamTabs teams={teams} value={team} onChange={setTeam} />} />
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        <Stat label="Open" value={c.open} />
        <Stat label="Unassigned" value={c.unassigned} tone={c.unassigned ? "action" : undefined} />
        <Stat label="SLA at risk" value={c.at_risk} tone={c.at_risk ? "action" : undefined} />
        <Stat label="SLA breached" value={c.breached} tone={c.breached ? "danger" : undefined} />
        <Stat label="Pending review" value={c.pending_review} />
        <Stat label="Waiting on customer" value={c.waiting_customer} />
        <Stat label="Delivered (7 days)" value={c.delivered_7d} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <section className="rounded-lg border bg-card p-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Workload by member</h2>
            <Link href="/work/team/allocation" className="text-xs text-primary hover:underline">Rebalance</Link>
          </div>
          <ul className="space-y-2">
            {data.workload.map((w) => (
              <li key={w.id} className="grid grid-cols-[140px_1fr_60px] items-center gap-3 text-[13px]">
                <span className="truncate">{w.name}</span>
                <span className="h-5 overflow-hidden rounded bg-muted">
                  <span className="flex h-full" style={{ width: `${(w.open / max) * 100}%` }}>
                    <span className="h-full bg-[var(--chart-1)]" style={{ width: `${w.open ? ((w.open - w.breached) / w.open) * 100 : 0}%` }} />
                    <span className="h-full bg-[var(--chart-4)]" style={{ width: `${w.open ? (w.breached / w.open) * 100 : 0}%` }} />
                  </span>
                </span>
                <span className="text-right tabular">{w.open}{w.breached ? <span className="text-[var(--tone-danger-fg)]"> · {w.breached}!</span> : ""}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-muted-foreground"><span className="mr-1 inline-block size-2 rounded-sm bg-[var(--chart-1)]" />open · <span className="mr-1 ml-2 inline-block size-2 rounded-sm bg-[var(--chart-4)]" />SLA breached</p>
        </section>
        <section className="rounded-lg border bg-card p-3">
          <h2 className="mb-3 text-sm font-semibold">Open work by state</h2>
          <div className="flex h-6 overflow-hidden rounded">
            {data.by_status.map((s, i) => <span key={s.label} title={`${s.label}: ${s.count}`} style={{ width: `${(s.count / statusTotal) * 100}%`, background: COLORS[i % 5] }} />)}
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-1.5 text-[13px]">
            {data.by_status.map((s, i) => (
              <li key={s.label} className="flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ background: COLORS[i % 5] }} />
                <span className="flex-1">{s.label}</span><span className="tabular">{s.count}</span></li>
            ))}
          </ul>
        </section>
        <section className="xl:col-span-2">
          <h2 className="mb-2 text-sm font-semibold">Needs attention · unassigned or SLA at risk</h2>
          <RequestTable rows={data.attention} cols={["number", "customer", "service", "assignee", "step", "flags", "sla"]} empty="Nothing at risk." />
        </section>
      </div>
    </>
  );
}
