"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Lock, UserPlus } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SlaBadge, StatusChip } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ActivityPanel, CommercialsPanel, DeliveryPanel, DocumentsPanel, NotesPanel, QueriesPanel, WorkflowPanel,
} from "@/components/work/workspace-panels";
import { useAction } from "@/hooks/use-action";
import { hasRole, useMe } from "@/hooks/use-me";
import { api } from "@/lib/api";
import { date, dateTime, label } from "@/lib/format";
import type { StaffRequestDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

const TABS = ["overview", "documents", "workflow", "queries", "notes", "commercials", "delivery", "activity"] as const;
type Tab = (typeof TABS)[number];

export default function Workspace() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: me } = useMe();
  const { data: r, error } = useQuery({ queryKey: ["work", "request", id], queryFn: () => api.get<StaffRequestDetail>(`/work/requests/${id}`) });
  const [tab, setTab] = useState<Tab>("overview");

  const isLeadHere = !!r && !!me?.teams?.some((t) => t.id === r.team_id && t.is_lead);
  const { data: members } = useQuery({
    queryKey: ["work", "members", r?.team_id],
    queryFn: () => api.get<{ id: string; name: string }[]>(`/work/team/members?team_id=${r!.team_id}`),
    enabled: isLeadHere,
  });
  const allocate = useAction((assignee_id?: string) => api.post(`/work/requests/${id}/allocate`, { assignee_id: assignee_id ?? null, row_version: r?.row_version }),
    { success: "Assignment updated" });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= TABS.length) setTab(TABS[n - 1]);
      if (e.key === "Escape" && !document.querySelector("[role=dialog]")) router.back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  if (error) return <p className="text-sm text-muted-foreground">Request not found or you don&apos;t have access.</p>;
  if (!r || !me) return <Skeleton className="h-[70vh]" />;

  const open = ["submitted", "in_progress"].includes(r.status);
  const canWork = open && (r.assignee_id === me.id || isLeadHere);
  const canBill = hasRole(me, "finance") || canWork;
  const isReviewer = hasRole(me, "reviewer") && !!me.teams?.some((t) => t.id === r.team_id);
  const inTeam = !!me.teams?.some((t) => t.id === r.team_id);
  const counts: Partial<Record<Tab, number>> = {
    documents: r.documents.filter((d) => d.status === "received").length,
    queries: r.queries.filter((q) => q.status !== "closed").length,
    notes: r.notes.length,
  };

  return (
    <div className="-m-4 flex min-h-[calc(100dvh-3rem)] flex-col lg:-m-5">
      <div className="border-b bg-card px-4 py-3 lg:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <button onClick={() => router.back()} className="text-muted-foreground hover:text-foreground" aria-label="Back"><ArrowLeft className="size-4" /></button>
          <span className="font-mono text-xs text-muted-foreground">{r.number}</span>
          {r.priority === "urgent" && <span className="flex items-center gap-1 text-xs font-medium text-[var(--tone-danger-fg)]"><AlertTriangle className="size-3.5" />Urgent</span>}
          <h1 className="text-base font-semibold">{r.customer} <span className="font-normal text-muted-foreground">· {r.service}{r.financial_year ? ` · FY ${r.financial_year}` : ""}</span></h1>
          <div className="ml-auto flex items-center gap-2">
            {!r.assignee_id && open && inTeam && <Button size="sm" onClick={() => allocate.mutate(undefined)} disabled={allocate.isPending}><UserPlus /> Allocate to me</Button>}
            {isLeadHere && open && members && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button size="sm" variant="outline">{r.assignee ? `Assigned: ${r.assignee}` : "Assign"}</Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel className="text-xs">Assign to</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {members.map((m) => (
                    <DropdownMenuItem key={m.id} disabled={m.id === r.assignee_id} onSelect={() => allocate.mutate(m.id)}>{m.name}</DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {!isLeadHere && r.assignee && <span className="text-xs text-muted-foreground">Assigned to <strong className="text-foreground">{r.assignee}</strong></span>}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          <Dim k="Status"><StatusChip value={r.status} /></Dim>
          <Dim k="Step">{r.current_step ?? "—"}</Dim>
          {r.config.requires_review && <Dim k="Review"><StatusChip value={r.review_status} /></Dim>}
          {r.config.requires_estimate && <Dim k="Commercial"><StatusChip value={r.commercial_status} /></Dim>}
          <Dim k="Payment"><StatusChip value={r.payment_status} /></Dim>
          <Dim k="SLA"><SlaBadge sla={r.sla} /> <span className="text-muted-foreground">due {dateTime(r.sla.due_at)}</span></Dim>
          {!canWork && open && <span className="flex items-center gap-1 text-muted-foreground"><Lock className="size-3" /> Read-only – not assigned to you</span>}
        </div>
      </div>

      <div className="flex gap-0.5 overflow-x-auto border-b bg-card px-3 lg:px-4" role="tablist">
        {TABS.map((t, i) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={cn("-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] capitalize",
              tab === t ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}>
            <kbd className="hidden font-mono text-[10px] text-muted-foreground/70 xl:inline">{i + 1}</kbd>
            {t === "notes" ? "Internal notes" : t}
            {!!counts[t] && <span className="rounded bg-muted px-1 text-[11px] tabular">{counts[t]}</span>}
          </button>
        ))}
      </div>

      <div className="grid flex-1 gap-0 xl:grid-cols-[1fr_300px]">
        <div className="min-w-0 p-4 lg:p-5">
          {tab === "overview" && <Overview r={r} go={setTab} />}
          {tab === "documents" && <DocumentsPanel r={r} canWork={canWork} />}
          {tab === "workflow" && <WorkflowPanel r={r} canWork={canWork} isReviewer={isReviewer} />}
          {tab === "queries" && <QueriesPanel r={r} canWork={canWork} />}
          {tab === "notes" && <NotesPanel r={r} />}
          {tab === "commercials" && <CommercialsPanel r={r} canBill={canBill && open} />}
          {tab === "delivery" && <DeliveryPanel r={r} canWork={canWork} />}
          {tab === "activity" && <ActivityPanel r={r} />}
        </div>
        <aside className="space-y-4 border-l bg-card/50 p-4 text-[13px]">
          <section>
            <h2 className="mb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Customer</h2>
            <div className="font-medium">{r.customer_info.name}</div>
            <div className="text-xs text-muted-foreground capitalize">{r.customer_info.kind}</div>
            <dl className="mt-2 space-y-1 text-xs">
              {[["Contact", `${r.customer_info.contact}`], ["Email", r.customer_info.contact_email], ["Phone", r.customer_info.phone], ["PAN", r.customer_info.pan], ["GSTIN", r.customer_info.gstin]].map(([k, v]) => v && (
                <div key={k} className="flex justify-between gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="truncate text-right font-mono">{v}</dd></div>
              ))}
            </dl>
          </section>
          <section>
            <h2 className="mb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Service rules · v{r.config.version}</h2>
            <ul className="space-y-1 text-xs">
              <li>Turnaround {r.config.turnaround_days} days</li>
              <li>{r.config.requires_estimate ? "Estimate approval before work" : `Fixed fee${r.config.base_fee ? ` ₹${Number(r.config.base_fee).toLocaleString("en-IN")}` : ""}`}</li>
              <li>Billing: {label(r.config.payment_stage)}</li>
              {r.config.requires_review && <li>Maker–checker review required</li>}
              {r.config.delivery_requires_payment && r.config.payment_stage !== "after_delivery" && <li>Delivery after payment</li>}
            </ul>
          </section>
          <section>
            <h2 className="mb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Dates</h2>
            <dl className="space-y-1 text-xs">
              <div className="flex justify-between"><dt className="text-muted-foreground">Received</dt><dd>{date(r.submitted_at)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">SLA due</dt><dd>{date(r.sla.due_at)}</dd></div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Dim({ k, children }: { k: string; children: React.ReactNode }) {
  return <span className="flex items-center gap-1.5"><span className="text-muted-foreground">{k}</span>{children}</span>;
}

function Overview({ r, go }: { r: StaffRequestDetail; go: (t: Tab) => void }) {
  const toReview = r.documents.filter((d) => d.status === "received").length;
  const awaitingCustomer = r.documents.filter((d) => d.mandatory && ["pending", "rejected"].includes(d.status)).length;
  const openQ = r.queries.filter((q) => q.status === "open").length;
  const replied = r.queries.filter((q) => q.status === "responded").length;
  const next: [string, Tab][] = [];
  if (r.status === "submitted") next.push(["Allocate this request to start work", "overview"]);
  if (toReview) next.push([`Review ${toReview} uploaded document${toReview > 1 ? "s" : ""}`, "documents"]);
  if (replied) next.push([`Customer replied to ${replied} quer${replied > 1 ? "ies" : "y"}`, "queries"]);
  if (r.commercial_status === "estimate_pending" || r.commercial_status === "estimate_rejected") next.push(["Prepare and send the estimate", "commercials"]);
  if (r.review_status === "returned") next.push(["Reviewer returned the work – see comments", "workflow"]);
  if (r.current_step && !r.work_gate) next.push([`Current step: ${r.current_step}`, "workflow"]);
  if (r.work_gate) next.push([r.work_gate, "commercials"]);
  if (!r.current_step && r.status === "in_progress" && r.delivery_blockers.length === 0) next.push(["Everything is ready – deliver to the customer", "delivery"]);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-lg border bg-card p-3 lg:col-span-2">
        <h3 className="mb-2 text-sm font-semibold">Next up</h3>
        {next.length ? (
          <ul className="space-y-1">
            {next.map(([t, tab]) => (
              <li key={t}><button onClick={() => go(tab)} className="w-full rounded px-2 py-1 text-left text-[13px] hover:bg-muted">→ {t}</button></li>
            ))}
          </ul>
        ) : <p className="text-xs text-muted-foreground">{["delivered", "closed"].includes(r.status) ? "Delivered." : "Waiting on the customer."}</p>}
      </section>
      <section className="rounded-lg border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">Customer&apos;s note</h3>
        <p className="text-[13px] whitespace-pre-wrap text-muted-foreground">{r.description || "—"}</p>
        {r.period && <p className="mt-2 text-xs">Period: {r.period}</p>}
      </section>
      <section className="rounded-lg border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">At a glance</h3>
        <dl className="grid grid-cols-2 gap-2 text-[13px]">
          <Glance k="Documents verified" v={`${r.documents.filter((d) => d.status === "verified").length}/${r.documents.length}`} onClick={() => go("documents")} />
          <Glance k="Awaiting from customer" v={awaitingCustomer} onClick={() => go("documents")} />
          <Glance k="Open queries" v={openQ} onClick={() => go("queries")} />
          <Glance k="Steps done" v={`${r.steps.filter((s) => s.status === "done").length}/${r.steps.length}`} onClick={() => go("workflow")} />
        </dl>
      </section>
    </div>
  );
}

function Glance({ k, v, onClick }: { k: string; v: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-md bg-muted/60 px-2 py-1.5 text-left hover:bg-muted">
      <dt className="text-[11px] text-muted-foreground">{k}</dt><dd className="text-base font-semibold tabular">{v}</dd>
    </button>
  );
}
