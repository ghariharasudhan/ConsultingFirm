"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, CircleAlert, Download, FileText, Loader2, MessageCircleQuestion } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { DocumentChecklist } from "@/components/portal/document-checklist";
import { InvoiceCard } from "@/components/portal/invoice-card";
import { Chip, Empty, ServiceIcon } from "@/components/shared/bits";
import { QueryThread } from "@/components/shared/query-thread";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { date, dateTime, money } from "@/lib/format";
import type { CustomerRequestDetail, Estimate } from "@/lib/types";
import { cn } from "@/lib/utils";

type Tab = "overview" | "documents" | "questions" | "estimate" | "payments" | "deliverables";

export default function RequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: r } = useQuery({ queryKey: ["portal", "request", id], queryFn: () => api.get<CustomerRequestDetail>(`/portal/requests/${id}`) });
  const [tab, setTab] = useState<Tab | null>(null);
  if (!r) return <Skeleton className="h-96 rounded-2xl" />;

  const openQueries = r.queries.filter((q) => q.status === "open").length;
  const docsNeeded = r.documents.filter((d) => d.mandatory && (d.status === "pending" || d.status === "rejected")).length;
  const estimateDue = r.estimates.some((e) => e.status === "sent");
  const toPay = r.invoices.filter((i) => Number(i.outstanding) > 0).length;
  const tabs: { key: Tab; label: string; badge?: number; show: boolean }[] = [
    { key: "overview", label: "Overview", show: true },
    { key: "documents", label: "Documents", badge: docsNeeded, show: true },
    { key: "questions", label: "Questions", badge: openQueries, show: r.queries.length > 0 },
    { key: "estimate", label: "Estimate", badge: estimateDue ? 1 : 0, show: r.estimates.length > 0 },
    { key: "payments", label: "Payments", badge: toPay, show: r.invoices.length > 0 },
    { key: "deliverables", label: "Deliverables", show: r.deliverables.length > 0 },
  ];
  // Default to wherever the customer needs to act.
  const active: Tab = tab ?? (openQueries ? "questions" : docsNeeded ? "documents" : estimateDue ? "estimate" : r.deliverables.length ? "deliverables" : toPay ? "payments" : "overview");
  const goToAction = () => setTab(openQueries ? "questions" : docsNeeded ? "documents" : estimateDue ? "estimate" : "payments");

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/portal/requests" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> My requests
      </Link>
      <header className="flex flex-wrap items-start gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-secondary text-primary"><ServiceIcon name={r.icon} className="size-7" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">{r.service}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {r.number}{r.financial_year ? ` · FY ${r.financial_year}` : ""}{r.period ? ` · ${r.period}` : ""} · {r.organisation}
          </p>
        </div>
        <Chip tone={r.tone} className="px-3 py-1 text-sm">{r.status}</Chip>
      </header>

      {r.action_needed && r.next_action && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl tone-action p-4">
          <span className="flex items-center gap-2 font-medium"><CircleAlert className="size-5" /> {r.next_action}</span>
          <Button size="sm" className="rounded-lg" onClick={goToAction}>Do it now</Button>
        </div>
      )}

      <ol className="mt-8 grid grid-cols-5 gap-1" aria-label="Progress">
        {r.progress.map((p, i) => (
          <li key={p.label} className="flex flex-col items-center text-center">
            <div className="flex w-full items-center">
              <span className={cn("h-0.5 flex-1", i === 0 ? "bg-transparent" : p.done || p.current ? "bg-primary" : "bg-border")} />
              <span className={cn("grid size-8 shrink-0 place-items-center rounded-full border-2 text-xs font-semibold",
                p.done ? "border-primary bg-primary text-primary-foreground" : p.current ? "border-primary bg-card text-primary" : "bg-card text-muted-foreground")}>
                {p.done ? <Check className="size-4" /> : p.current ? <Loader2 className="size-4 animate-spin [animation-duration:3s]" /> : i + 1}
              </span>
              <span className={cn("h-0.5 flex-1", i === r.progress.length - 1 ? "bg-transparent" : p.done ? "bg-primary" : "bg-border")} />
            </div>
            <span className={cn("mt-2 text-xs sm:text-sm", p.done || p.current ? "font-medium" : "text-muted-foreground")}>{p.label}</span>
            {p.at && <span className="hidden text-xs text-muted-foreground sm:block">{date(p.at)}</span>}
          </li>
        ))}
      </ol>

      <div className="mt-8 flex gap-1 overflow-x-auto border-b" role="tablist">
        {tabs.filter((t) => t.show).map((t) => (
          <button key={t.key} role="tab" aria-selected={active === t.key} onClick={() => setTab(t.key)}
            className={cn("-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium",
              active === t.key ? "border-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label}
            {!!t.badge && <span className="grid size-5 place-items-center rounded-full bg-marigold text-[11px] font-semibold text-foreground">{t.badge}</span>}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {active === "overview" && (
          <div className="grid gap-8 md:grid-cols-[1fr_1.2fr]">
            <section className="space-y-4">
              <h2 className="font-semibold">Details</h2>
              <dl className="space-y-3 rounded-2xl border bg-card p-5 text-sm">
                <Row k="Submitted" v={r.submitted_at ? date(r.submitted_at) : "Not yet"} />
                <Row k="Typical timeline" v={r.service_info.timeline ?? `${r.service_info.turnaround_days} days`} />
                <Row k="Priority" v={r.priority === "urgent" ? "Urgent" : "Standard"} />
                <Row k="Fee" v={r.service_info.fee_text ?? "—"} />
                {r.description && <Row k="Your notes" v={r.description} />}
              </dl>
              {r.raw_status === "submitted" && <CancelButton id={r.id} />}
            </section>
            <section>
              <h2 className="mb-4 font-semibold">Activity</h2>
              <ol className="space-y-4">
                {r.timeline.map((e) => (
                  <li key={e.id} className="flex gap-3">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary/60" />
                    <span className="text-sm"><span className="block">{e.summary}</span>
                      <span className="text-xs text-muted-foreground">{e.actor} · {dateTime(e.at)}</span></span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
        {active === "documents" && <DocumentChecklist requestId={r.id} docs={r.documents} editable={r.is_open || r.raw_status === "draft"} />}
        {active === "questions" && (
          <div className="space-y-4">
            {r.queries.length ? [...r.queries].sort((a, b) => (a.status === "open" ? -1 : b.status === "open" ? 1 : 0)).map((q) => (
              <QueryThread key={q.id} q={q} side="customer" replyPath={`/portal/requests/${r.id}/queries/${q.id}/reply`} />
            )) : <Empty icon={MessageCircleQuestion} title="No questions yet" />}
          </div>
        )}
        {active === "estimate" && <div className="space-y-4">{r.estimates.map((e) => <EstimateCard key={e.id} e={e} requestId={r.id} />)}</div>}
        {active === "payments" && <div className="space-y-4">{r.invoices.map((i) => <InvoiceCard key={i.id} inv={i} />)}</div>}
        {active === "deliverables" && (
          <div className="space-y-3">
            {r.raw_status === "delivered" && Number(r.invoices.reduce((s, i) => s + Number(i.outstanding), 0)) > 0 && (
              <p className="rounded-xl tone-action p-3 text-sm">Your documents are ready. Please clear the outstanding invoice when you can.</p>
            )}
            {r.deliverables.map((d) => (
              <a key={d.id} href={`${d.file.url}?inline=false`} className="flex items-center gap-4 rounded-2xl border bg-card p-4 hover:border-primary/40">
                <span className="grid size-11 place-items-center rounded-xl tone-success"><FileText className="size-5" /></span>
                <span className="flex-1"><span className="block font-medium">{d.title}</span>
                  <span className="text-sm text-muted-foreground">{d.file.filename} · {date(d.created_at)}</span></span>
                <Download className="size-5 text-primary" />
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium whitespace-pre-line">{v}</dd></div>;
}

function EstimateCard({ e, requestId }: { e: Estimate; requestId: string }) {
  const [reason, setReason] = useState("");
  const approve = useAction(() => api.post(`/portal/requests/${requestId}/estimates/${e.id}/approve`), { success: "Estimate approved – we'll get started." });
  const reject = useAction(() => api.post(`/portal/requests/${requestId}/estimates/${e.id}/reject`, { reason }), { success: "We've let the team know." });
  return (
    <div className="rounded-2xl border bg-card p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm text-muted-foreground">Estimate · revision {e.revision}</div>
          <div className="mt-1 text-3xl font-semibold tabular">{money(e.total)}</div>
          <div className="text-sm text-muted-foreground">including GST</div>
        </div>
        <Chip tone={e.status === "sent" ? "action" : e.status === "approved" ? "success" : "danger"}>
          {e.status === "sent" ? "Awaiting your approval" : e.status === "approved" ? "Approved" : "Declined"}
        </Chip>
      </div>
      <dl className="mt-5 grid max-w-sm grid-cols-2 gap-y-1.5 text-sm tabular">
        <dt className="text-muted-foreground">Professional fees</dt><dd className="text-right">{money(e.amount)}</dd>
        {Number(e.discount) > 0 && (<><dt className="text-muted-foreground">Discount</dt><dd className="text-right">− {money(e.discount)}</dd></>)}
        <dt className="text-muted-foreground">GST {e.tax_rate}%</dt><dd className="text-right">{money(e.tax_amount)}</dd>
      </dl>
      {e.scope_notes && <p className="mt-4 rounded-xl bg-muted p-3 text-sm whitespace-pre-line">{e.scope_notes}</p>}
      {e.rejection_reason && <p className="mt-3 text-sm text-muted-foreground">Your reason: {e.rejection_reason}</p>}
      {e.status === "sent" && (
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Dialog>
            <DialogTrigger asChild><Button variant="outline" className="h-11 rounded-xl px-5">Decline</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Decline this estimate?</DialogTitle>
                <DialogDescription>Tell us what doesn&apos;t work and we&apos;ll get back to you with a revised estimate.</DialogDescription></DialogHeader>
              <Textarea rows={3} value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder="e.g. Budget is lower, or scope should exclude…" />
              <Button variant="destructive" disabled={!reason.trim() || reject.isPending} onClick={() => reject.mutate()}>Decline estimate</Button>
            </DialogContent>
          </Dialog>
          <Button className="h-11 rounded-xl px-6" disabled={approve.isPending} onClick={() => approve.mutate()}>
            {approve.isPending ? <Loader2 className="animate-spin" /> : "Approve estimate"}
          </Button>
        </div>
      )}
    </div>
  );
}

function CancelButton({ id }: { id: string }) {
  const cancel = useAction(() => api.post(`/portal/requests/${id}/cancel`, { reason: "Cancelled by customer" }), { success: "Request cancelled" });
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="ghost" className="text-muted-foreground">Cancel this request</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Cancel this request?</DialogTitle>
          <DialogDescription>We haven&apos;t started work yet, so nothing is charged. You can always raise a new request.</DialogDescription></DialogHeader>
        <Button variant="destructive" onClick={() => cancel.mutate()} disabled={cancel.isPending}>Yes, cancel it</Button>
      </DialogContent>
    </Dialog>
  );
}
