"use client";

import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { KeyHints, RequestTable } from "@/components/work/request-table";
import { WorkTitle } from "@/components/work/work-shell";
import { api } from "@/lib/api";
import type { StaffRow } from "@/lib/types";

export default function ReviewQueue() {
  const { data } = useQuery({ queryKey: ["work", "review"], queryFn: () => api.get<StaffRow[]>("/work/review/queue") });
  const mine = (data ?? []).filter((r) => r.is_own_work);
  const rows = (data ?? []).filter((r) => !r.is_own_work);
  return (
    <>
      <WorkTitle title="Review" subtitle="Work submitted for internal review in your teams. You can't review work you prepared." />
      {!data ? <Skeleton className="h-64" /> : (
        <>
          <RequestTable rows={rows} autoFocus cols={["number", "customer", "service", "assignee", "submitted", "sla"]} empty="Nothing waiting for your review." />
          <KeyHints hints={[["j/k", "move"], ["Enter", "open and review"]]} />
          {mine.length > 0 && (
            <section className="mt-6">
              <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Your own work with another reviewer</h2>
              <RequestTable rows={mine} cols={["number", "customer", "service", "sla"]} />
            </section>
          )}
        </>
      )}
    </>
  );
}
