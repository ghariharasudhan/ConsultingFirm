"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Stat } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RequestTable } from "@/components/work/request-table";
import { WorkTitle } from "@/components/work/work-shell";
import { useAction } from "@/hooks/use-action";
import { hasRole, useMe } from "@/hooks/use-me";
import { api } from "@/lib/api";
import type { StaffRow } from "@/lib/types";

interface Summary {
  counts: Record<"my_work" | "queue" | "pending_review" | "waiting_customer" | "due_today" | "overdue" | "returned", number>;
  my_work: StaffRow[]; queue: StaffRow[]; review: StaffRow[];
}

export default function MyDay() {
  const router = useRouter();
  const { data: me } = useMe();
  const noTeam = me && !me.teams?.length;
  useEffect(() => { if (noTeam && hasRole(me, "finance")) router.replace("/work/finance"); }, [noTeam, me, router]);
  const { data } = useQuery({ queryKey: ["work", "summary"], queryFn: () => api.get<Summary>("/work/summary"), enabled: !noTeam });
  const take = useAction((r: StaffRow) => api.post(`/work/requests/${r.id}/allocate`, { row_version: r.row_version }),
    { success: "Allocated to you" });

  if (!data) return <Skeleton className="h-96" />;
  const c = data.counts;
  return (
    <>
      <WorkTitle title={`My day`} subtitle={new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })} />
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        <Stat label="My open work" value={c.my_work} onClick={() => router.push("/work/my")} />
        <Stat label="Team queue" value={c.queue} onClick={() => router.push("/work/queue")} />
        <Stat label="Overdue" value={c.overdue} tone={c.overdue ? "danger" : undefined} />
        <Stat label="Due in 24h" value={c.due_today} tone={c.due_today ? "action" : undefined} />
        <Stat label="Waiting on customer" value={c.waiting_customer} />
        <Stat label="Returned by reviewer" value={c.returned} tone={c.returned ? "action" : undefined} />
        {hasRole(me, "reviewer") && <Stat label="Awaiting my review" value={c.pending_review} onClick={() => router.push("/work/review")} />}
      </div>
      <div className="grid gap-5 2xl:grid-cols-2">
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold">My work · by due date</h2>
            <Link href="/work/my" className="text-xs text-primary hover:underline">All my work</Link>
          </div>
          <RequestTable rows={data.my_work} cols={["number", "customer", "service", "step", "flags", "sla"]} empty="Nothing assigned to you. Pick something from the team queue." />
        </section>
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Team queue · unassigned</h2>
            <Link href="/work/queue" className="text-xs text-primary hover:underline">Open queue</Link>
          </div>
          <RequestTable rows={data.queue} cols={["number", "customer", "service", "submitted", "sla"]} empty="The queue is empty."
            action={(r) => <Button size="xs" variant="outline" disabled={take.isPending} onClick={() => take.mutate(r)}>Allocate to me</Button>} />
        </section>
        {data.review.length > 0 && (
          <section className="2xl:col-span-2">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Awaiting your review</h2>
              <Link href="/work/review" className="text-xs text-primary hover:underline">Review queue</Link>
            </div>
            <RequestTable rows={data.review} cols={["number", "customer", "service", "assignee", "sla"]} />
          </section>
        )}
      </div>
    </>
  );
}
