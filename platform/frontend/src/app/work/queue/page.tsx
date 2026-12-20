"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { KeyHints, RequestTable } from "@/components/work/request-table";
import { WorkTitle } from "@/components/work/work-shell";
import { useAction } from "@/hooks/use-action";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api";
import type { StaffRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function QueuePage() {
  const { data: me } = useMe();
  const [team, setTeam] = useState<string>("all");
  const { data } = useQuery({
    queryKey: ["work", "queue", team],
    queryFn: () => api.get<StaffRow[]>(`/work/queue${team !== "all" ? `?team_id=${team}` : ""}`),
    refetchInterval: 30_000,
  });
  const take = useAction((r: StaffRow) => api.post(`/work/requests/${r.id}/allocate`, { row_version: r.row_version }),
    { success: "Allocated to you – it's in My work" });

  return (
    <>
      <WorkTitle title="Team queue" subtitle="Unassigned requests for your teams, most urgent first." />
      {(me?.teams?.length ?? 0) > 1 && (
        <div className="mb-3 flex gap-1">
          {[{ id: "all", name: "All my teams" }, ...(me?.teams ?? [])].map((t) => (
            <button key={t.id} onClick={() => setTeam(t.id)}
              className={cn("rounded-md border px-2.5 py-1 text-xs", team === t.id ? "border-primary bg-secondary font-medium" : "bg-card hover:bg-muted")}>{t.name}</button>
          ))}
        </div>
      )}
      {!data ? <Skeleton className="h-64" /> : (
        <>
          <RequestTable rows={data} autoFocus actionKey="a" onKeyAction={(r) => take.mutate(r)}
            cols={["number", "customer", "service", "team", "flags", "submitted", "sla"]}
            empty="Nothing waiting. New requests appear here automatically."
            action={(r) => <Button size="xs" disabled={take.isPending} onClick={() => take.mutate(r)}>Allocate to me</Button>} />
          <KeyHints hints={[["j/k", "move"], ["Enter", "open"], ["a", "allocate to me"]]} />
        </>
      )}
    </>
  );
}
