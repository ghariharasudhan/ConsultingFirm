"use client";

import { useQuery } from "@tanstack/react-query";
import { Inbox, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageTitle } from "@/components/portal/portal-shell";
import { RequestCard } from "@/components/portal/request-card";
import { Empty } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { CustomerRequestRow } from "@/lib/types";
import { cn } from "@/lib/utils";

const TABS: { key: string; label: string; test: (r: CustomerRequestRow) => boolean }[] = [
  { key: "all", label: "All", test: () => true },
  { key: "action", label: "Needs you", test: (r) => r.action_needed && r.raw_status !== "draft" },
  { key: "active", label: "In progress", test: (r) => r.is_open },
  { key: "done", label: "Completed", test: (r) => ["delivered", "closed"].includes(r.raw_status) },
  { key: "draft", label: "Drafts", test: (r) => r.raw_status === "draft" },
];

function RequestsList() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") ?? "all";
  const { data, isLoading } = useQuery({ queryKey: ["portal", "requests"], queryFn: () => api.get<CustomerRequestRow[]>("/portal/requests") });
  const current = TABS.find((t) => t.key === tab) ?? TABS[0];
  const rows = (data ?? []).filter(current.test);

  return (
    <>
      <PageTitle title="My requests" subtitle="Everything you've asked us to do, and where it stands."
        action={<Button asChild className="h-10 rounded-full px-5"><Link href="/portal/services"><Plus /> New request</Link></Button>} />
      <div className="mb-6 flex gap-1 overflow-x-auto border-b" role="tablist">
        {TABS.map((t) => {
          const n = (data ?? []).filter(t.test).length;
          return (
            <button key={t.key} role="tab" aria-selected={t.key === current.key}
              onClick={() => router.replace(`/portal/requests${t.key === "all" ? "" : `?tab=${t.key}`}`)}
              className={cn("-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium",
                t.key === current.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
              {t.label}{data && <span className="ml-1.5 text-muted-foreground">{n}</span>}
            </button>
          );
        })}
      </div>
      {isLoading ? (
        <div className="space-y-3">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
      ) : rows.length ? (
        <div className="space-y-3">{rows.map((r) => <RequestCard key={r.id} r={r} />)}</div>
      ) : (
        <Empty icon={Inbox} title="Nothing here">{tab === "action" ? "You're all caught up." : "Requests you create will appear here."}</Empty>
      )}
    </>
  );
}

export default function Page() {
  return <Suspense><RequestsList /></Suspense>;
}
