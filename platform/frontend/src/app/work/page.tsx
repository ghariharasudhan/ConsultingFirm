"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { NextStep } from "@/components/shared/kit";
import { RequestList } from "@/components/work/request-table";
import { can, useMe } from "@/hooks/use-me";
import { useRegistrations } from "@/hooks/use-registrations";
import type { StaffRow } from "@/lib/types";

/** One list for every role: an agent's requests, payments for Finance, reviews for reviewers. */
export default function MyWork() {
  const { data: me } = useMe();
  const allocates = can(me, "work") || can(me, "view_all");
  return <RequestList view="my" title="My work" notice={<ApprovalsNotice />}
    subtitle={[allocates && "requests allocated to you or for you to allocate", can(me, "payments") && "estimates and payments to handle", can(me, "review") && "work to review"]
      .filter(Boolean).join(", ").replace(/^./, (c) => c.toUpperCase())}
    extraTiles={[{ key: "mine", label: "Waiting on me", tone: "danger", test: (r) => (r.pending_with === "agent" && !!r.assignee_id && r.assignee_id === me?.id)
        || (r.pending_with === "finance" && can(me, "payments")) || (r.pending_with === "reviewer" && can(me, "review") && r.assignee_id !== me?.id) },
      ...(allocates ? [{ key: "new", label: "To allocate", test: (r: StaffRow) => !r.assignee_id, tone: "action" as const }] : [])]} />;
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
