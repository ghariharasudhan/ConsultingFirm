"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { SlaBadge } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RequestTable } from "@/components/work/request-table";
import { TeamTabs, useLeadTeam } from "@/components/work/team-picker";
import { WorkTitle } from "@/components/work/work-shell";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import type { StaffRow } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Member { id: string; name: string; roles: string[]; is_lead: boolean }

export default function Allocation() {
  const [team, setTeam] = useState<string | null>(null);
  const teams = useLeadTeam(team, setTeam);
  const [view, setView] = useState<"board" | "list">("board");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const { data: rows } = useQuery({ queryKey: ["work", "team-open", team], queryFn: () => api.get<StaffRow[]>(`/work/requests?status=open&team_id=${team}`), enabled: !!team });
  const { data: members } = useQuery({ queryKey: ["work", "members", team], queryFn: () => api.get<Member[]>(`/work/team/members?team_id=${team}`), enabled: !!team });
  const assign = useAction(({ ids, to }: { ids: string[]; to: string }) => api.post<{ count: number }>("/work/requests/bulk-assign", { request_ids: ids, assignee_id: to }),
    { success: (r) => `Assigned ${r.count} request(s)`, onDone: () => setSelected(new Set()) });

  if (!rows || !members) return <Skeleton className="h-96" />;
  const cols = [{ id: "none", name: "Unassigned" }, ...members];
  const byCol = (id: string) => rows.filter((r) => (id === "none" ? !r.assignee_id : r.assignee_id === id));

  return (
    <>
      <WorkTitle title="Allocation" subtitle="Drag cards between people, or select rows and assign in bulk."
        actions={<>
          <TeamTabs teams={teams} value={team} onChange={(t) => { setTeam(t); setSelected(new Set()); }} />
          <div className="flex rounded-md border bg-card p-0.5 text-xs">
            {(["board", "list"] as const).map((v) => <button key={v} onClick={() => setView(v)} className={cn("rounded px-2 py-0.5 capitalize", view === v && "bg-muted font-medium")}>{v}</button>)}
          </div>
        </>} />

      {view === "list" ? (
        <>
          {selected.size > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-2 rounded-md border bg-secondary px-3 py-2 text-xs">
              <strong>{selected.size} selected</strong> → assign to
              {members.map((m) => <Button key={m.id} size="xs" variant="outline" onClick={() => assign.mutate({ ids: [...selected], to: m.id })}>{m.name}</Button>)}
            </div>
          )}
          <RequestTable rows={rows} autoFocus selectable selected={selected} onSelect={setSelected}
            cols={["number", "customer", "service", "assignee", "step", "flags", "sla"]} />
        </>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {cols.map((c) => {
            const items = byCol(c.id);
            return (
              <section key={c.id}
                onDragOver={(e) => { if (c.id !== "none") { e.preventDefault(); setOver(c.id); } }}
                onDragLeave={() => setOver(null)}
                onDrop={() => { if (dragId && c.id !== "none") assign.mutate({ ids: [dragId], to: c.id }); setDragId(null); setOver(null); }}
                className={cn("flex w-64 shrink-0 flex-col rounded-lg border bg-muted/40", over === c.id && "border-primary bg-accent/50")}>
                <header className="flex items-center justify-between border-b px-3 py-2">
                  <span className="text-[13px] font-semibold">{c.name}</span>
                  <span className="rounded bg-card px-1.5 text-xs tabular">{items.length}</span>
                </header>
                <div className="flex min-h-24 flex-col gap-1.5 p-2">
                  {items.map((r) => (
                    <a key={r.id} href={`/work/requests/${r.id}`} draggable onDragStart={() => setDragId(r.id)} onDragEnd={() => setDragId(null)}
                      className={cn("cursor-grab rounded-md border bg-card p-2 text-xs shadow-xs active:cursor-grabbing", dragId === r.id && "opacity-50")}>
                      <div className="flex items-center justify-between"><span className="font-mono">{r.number}</span><SlaBadge sla={r.sla} compact /></div>
                      <div className="mt-1 truncate font-medium">{r.customer}</div>
                      <div className="truncate text-muted-foreground">{r.service}</div>
                    </a>
                  ))}
                  {!items.length && <p className="p-2 text-center text-[11px] text-muted-foreground">{c.id === "none" ? "Nothing unassigned" : "Drop here"}</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
