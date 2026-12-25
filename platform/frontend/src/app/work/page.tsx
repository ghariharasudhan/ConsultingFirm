"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { NextStep } from "@/components/shared/kit";
import { RequestList } from "@/components/work/request-table";
import { useRegistrations } from "@/hooks/use-registrations";

export default function MyWork() {
  return <RequestList view="my" title="My work" subtitle="Requests allocated to you, and new ones for you to allocate." notice={<ApprovalsNotice />}
    extraTiles={[{ key: "new", label: "To allocate", test: (r) => !r.assignee_id, tone: "action" },
      { key: "mine", label: "Waiting on me", test: (r) => !!r.assignee_id && r.pending_with === "agent" }]} />;
}

/** New customers are not requests until approved, so they never show in the list below. */
function ApprovalsNotice() {
  const { data } = useRegistrations();
  const count = data?.counts.pending ?? 0;
  const latest = data?.items[0];
  if (!count || !latest) return null;
  return (
    <NextStep tone="action" title="Customer approvals" className="mb-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span>
          <b className="font-semibold">{count === 1 ? "1 new customer is" : `${count} new customers are`} waiting for approval.</b>{" "}
          {count > 1 && "Latest: "}{latest.business_name || latest.full_name} · {latest.service_name}
        </span>
        <Link href="/work/approvals" className="inline-flex items-center gap-1 font-semibold text-link hover:underline">Review <ArrowRight className="size-4" aria-hidden /></Link>
      </div>
    </NextStep>
  );
}
