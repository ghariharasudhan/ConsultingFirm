"use client";

import { useQuery } from "@tanstack/react-query";
import { Download, Loader2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { PayForm } from "@/components/portal/pay-form";
import { Chip, FileLink, OriginChip } from "@/components/shared/bits";
import { Card, NextStep, PageShell, SectionTitle, type Step, Stepper } from "@/components/shared/kit";
import { TicketThread } from "@/components/shared/ticket-thread";
import { AcceptedTypes, TypedUpload } from "@/components/shared/typed-upload";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { api, fileUrl, formData } from "@/lib/api";
import { date, dateTime, money, STAGE_LABEL } from "@/lib/format";
import type { CustomerRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function PortalRequest() {
  const { id } = useParams<{ id: string }>();
  const { data: r, isError } = useQuery({ queryKey: ["portal", "request", id], queryFn: () => api.get<CustomerRequest>(`/portal/requests/${id}`) });
  const [uploading, setUploading] = useState<string | null>(null);
  const upload = useAction(async ({ doc, files, type }: { doc: string; files: File[]; type: string }) => {
    setUploading(doc);
    try {
      for (const f of files) await api.form(`/portal/requests/${id}/documents/${doc}/files`, formData({ file: f, document_type: type }));
    } finally {
      setUploading(null);
    }
  }, { success: "Uploaded" });
  const approve = useAction(() => api.post(`/portal/requests/${id}/estimate/approve`), { success: "Estimate approved" });
  const reply = useAction(({ ticket, body, file }: { ticket: string; body: string; file: File | null }) =>
    api.form(`/portal/requests/${id}/tickets/${ticket}/reply`, formData({ body, file })), { success: "Reply sent" });

  if (isError) return <PageShell title="Request not found"><Link href="/portal" className="text-primary underline">My requests</Link></PageShell>;
  if (!r) return <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />;

  const due = r.payments.find((p) => p.id === r.current_payment_id && p.state === "requested");
  const checking = r.payments.find((p) => p.id === r.current_payment_id && p.state === "reported");
  const paid = r.payments.filter((p) => p.stage !== "estimate");
  const questions = r.tickets.filter((t) => t.needs_reply);
  const cur = r.path.findIndex((p) => p.code === r.status.code);
  const curIdx = cur >= 0 ? cur : r.path.findIndex((p) => p.code === "in_progress");
  const closed = r.status.code === "completed" || r.status.code === "cancelled";
  const steps: Step[] = r.path.map((p, i) => ({
    label: p.label,
    state: closed && r.status.code === "completed" ? "done" : i < curIdx ? "done" : i === curIdx ? (r.waiting_on_you ? "waiting" : "current") : "todo",
    sub: i === curIdx && !closed ? (r.waiting_on_you ? "Waiting for you" : r.status.label !== p.label ? r.status.label : undefined) : undefined,
  }));

  return (
    <PageShell crumbs={[{ label: "My requests", href: "/portal" }, { label: r.number }]} title={r.service_name}
      subtitle={<span className="flex flex-wrap items-center gap-x-1.5 gap-y-1"><span>{r.number} · submitted {date(r.submitted_at)} · created by</span> <OriginChip origin={r.origin} portal /></span>}
      actions={<Chip tone={r.waiting_on_you ? "danger" : closed ? "success" : "info"} className="px-3 py-1 text-sm">{r.status.label}</Chip>}>
      <Card><Stepper steps={steps} /></Card>
      {r.origin.by === "staff" && !closed && (
        <NextStep title="Created for you" className="mt-5">Our agent created this request for you (received by: {r.origin.source}). Check the details under <a href="#details" className="font-semibold underline">Your request</a>, and tell us if anything is wrong.</NextStep>
      )}

      {(due || questions.length > 0 || checking) && (
        <div className="mt-5 space-y-3">
          {due?.stage === "estimate" ? (
            <Card title="Estimate for your approval">
              <div className="flex flex-wrap items-center gap-3">
                <div className="text-2xl font-semibold tabular">{money(due.amount)}</div>
                {due.note && <div className="text-sm text-muted-foreground">{due.note}</div>}
                <Button className="ml-auto" disabled={approve.isPending} onClick={() => approve.mutate()}>Approve estimate</Button>
              </div>
            </Card>
          ) : due && <Card title={`${STAGE_LABEL[due.stage]} payment due`}><PayForm requestId={r.id} payment={due} /></Card>}
          {checking && <NextStep title="Payment being checked">We received your payment details ({checking.mode_label} {checking.reference}). Our accounts team is confirming it.</NextStep>}
          {questions.length > 0 && <NextStep tone="danger" title="We have a question for you">Reply below under <a href="#questions" className="font-semibold underline">Questions</a>.</NextStep>}
        </div>
      )}

      {r.deliverables.length > 0 && (
        <>
          <SectionTitle hint={r.delivered_at ? `delivered ${date(r.delivered_at)}` : undefined}>Your documents</SectionTitle>
          <Card>
            {r.delivery_message && <p className="mb-4 text-sm whitespace-pre-line">{r.delivery_message}</p>}
            <ul className="divide-y">
              {r.deliverables.map((f) => (
                <li key={f.id} className="flex items-center gap-3 py-2.5">
                  <FileLink file={f} className="flex-1" />
                  <span className="text-xs text-muted-foreground">{f.doc_type}</span>
                  <a href={fileUrl(f.id, true)} className="rounded-full p-1.5 hover:bg-muted" aria-label={`Download ${f.filename}`}><Download className="size-4" /></a>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      <SectionTitle hint={`${r.documents.filter((d) => d.files.length).length} of ${r.documents.length} uploaded`}>Documents you gave us</SectionTitle>
      <Card bodyClassName="p-0">
        <ul className="divide-y">
          {r.documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-start gap-3 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  {d.name}
                  {d.review_state === "issue" && <Chip tone="danger">Please upload again</Chip>}
                  {d.review_state === "reviewed" && <Chip tone="success">Checked</Chip>}
                  {!d.required && !d.files.length && <span className="text-xs font-normal text-muted-foreground">if applicable</span>}
                </div>
                {d.explanation && <p className="text-xs text-muted-foreground">{d.explanation}</p>}
                {r.can_upload && <AcceptedTypes types={d.types} name={d.name} />}
                <div className="mt-1 flex flex-col gap-1">{d.files.map((f) => <FileLink key={f.id} file={f} type={f.document_type} />)}</div>
              </div>
              {r.can_upload && <TypedUpload types={d.types} name={d.name} busy={uploading === d.id} label="Upload"
                onFiles={(files, type) => upload.mutate({ doc: d.id, files, type: type.code })} />}
            </li>
          ))}
        </ul>
      </Card>

      {r.tickets.length > 0 && (
        <>
          <SectionTitle hint={questions.length ? `${questions.length} waiting for your reply` : undefined}>Questions</SectionTitle>
          <div id="questions" className="space-y-4">
            {r.tickets.map((t) => (
              <Card key={t.id} title={t.subject} subtitle={t.number}
                actions={<Chip tone={t.state === "closed" ? "success" : t.needs_reply ? "danger" : "info"}>
                  {t.state === "closed" ? "Closed" : t.needs_reply ? "Waiting for you" : "With our team"}</Chip>}>
                <TicketThread messages={t.messages} mine={(m) => m.side === "customer"} canReply={t.state !== "closed"} allowEmptyWithFile
                  busy={reply.isPending} onSend={(body, file) => reply.mutateAsync({ ticket: t.id, body, file })} />
              </Card>
            ))}
          </div>
        </>
      )}

      <div className="mt-7 grid gap-5 md:grid-cols-2">
        <Card title="Payments">
          {paid.length === 0 ? <p className="text-sm text-muted-foreground">No payments asked for yet.</p> : (
            <ul className="divide-y text-sm">
              {paid.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2">
                  <span className="flex-1">{STAGE_LABEL[p.stage]}{p.reference && <span className="text-muted-foreground"> · {p.reference}</span>}</span>
                  <span className="font-semibold tabular">{money(p.amount)}</span>
                  <Chip tone={p.state === "confirmed" ? "success" : p.state === "reported" ? "info" : "danger"}>
                    {p.state === "confirmed" ? "Paid" : p.state === "reported" ? "Checking" : "Due"}</Chip>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Your request" id="details">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {r.answers.map((a) => <div key={a.label}><dt className="text-xs text-muted-foreground">{a.label}</dt><dd className="font-medium">{a.value}</dd></div>)}
            <div><dt className="text-xs text-muted-foreground">Created by</dt><dd className="font-medium">{r.origin.by === "staff" ? "Our agent" : "You"}</dd></div>
            {r.origin.source && <div><dt className="text-xs text-muted-foreground">Received by</dt><dd className="font-medium">{r.origin.source}</dd></div>}
            <div><dt className="text-xs text-muted-foreground">Urgency</dt><dd className="font-medium">{r.urgency ?? "—"}</dd></div>
            {r.note && <div className="sm:col-span-2"><dt className="text-xs text-muted-foreground">{r.origin.by === "staff" ? "Note from our agent" : "Your note"}</dt><dd className="whitespace-pre-line">{r.note}</dd></div>}
          </dl>
        </Card>
      </div>

      <SectionTitle>History</SectionTitle>
      <Card>
        <ol className="space-y-3">
          {r.timeline.map((e, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", i === 0 ? "bg-primary" : "bg-border")} />
              <span className="flex-1">{e.summary}<span className="block text-xs text-muted-foreground">{e.by} · {dateTime(e.at)}</span></span>
            </li>
          ))}
        </ol>
      </Card>
    </PageShell>
  );
}
