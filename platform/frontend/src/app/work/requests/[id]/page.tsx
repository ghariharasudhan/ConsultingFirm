"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Loader2, MessageSquare } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Chip, FileLink, PENDING_TONE, PendingChip, SlaBadge, Tag } from "@/components/shared/bits";
import { Card, Facts, Field, NextStep, PageShell, SectionTitle, type Step, Stepper } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { type DrawerState, TicketsDrawer } from "@/components/work/tickets-drawer";
import { ITEM_STATE, WorkItems } from "@/components/work/work-items";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { date, dateTime, KIND_LABEL, money, PENDING_LABEL, shortDate, STAGE_LABEL } from "@/lib/format";
import type { StaffRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAYMENT_STATUSES = ["estimate", "advance", "pre_delivery", "final_payment"];
const DOC_STATE = { pending: ["Not reviewed", "muted"], reviewed: ["Reviewed", "success"], issue: ["Issue · ticket", "danger"] } as const;

export default function Workspace() {
  const { id } = useParams<{ id: string }>();
  const { data: r, isError } = useQuery({ queryKey: ["work", "request", id], queryFn: () => api.get<StaffRequest>(`/work/requests/${id}`) });
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  if (isError) return <PageShell title="Request not found"><Link href="/work" className="text-primary underline">My work</Link></PageShell>;
  if (!r) return <Loader2 className="mx-auto mt-10 size-6 animate-spin text-muted-foreground" />;
  return <Screen key={r.id} r={r} drawer={drawer} setDrawer={setDrawer} selected={selected} setSelected={setSelected} />;
}

function Screen({ r, drawer, setDrawer, selected, setSelected }: {
  r: StaffRequest; drawer: DrawerState; setDrawer: (d: DrawerState) => void; selected: Set<string>; setSelected: (s: Set<string>) => void;
}) {
  const base = `/work/requests/${r.id}`;
  const code = r.status.code;
  const closed = code === "completed" || code === "cancelled";
  const waiting = r.pending_with === "customer" || r.pending_with === "third_party";
  const openTickets = r.tickets.filter((t) => t.state !== "closed").length;
  const payment = r.payments.find((p) => p.id === r.current_payment_id);
  const readyStates = r.uses.review ? ["approved"] : ["complete", "approved"];
  const workReady = r.work_items.length > 0 && r.work_items.every((i) => readyStates.includes(i.state));
  const preDeliveryPaid = r.payments.some((p) => p.stage === "pre_delivery" && p.state === "confirmed");
  const pastIntake = !["submitted", "estimate", "advance"].includes(code) || r.work_items.some((i) => i.state !== "open");

  const allocate = useAction((assignee_id?: string) => api.post(`${base}/allocate`, { assignee_id }), { success: "Allocated" });
  const move = useAction((c: string) => api.post(`${base}/status`, { code: c }), { success: "Status changed" });
  const docsDone = useAction(() => api.post(`${base}/documents-done`), { success: "Moved on" });
  const sendReview = useAction(() => api.post(`${base}/review/send`, { item_ids: [...selected] }),
    { success: "Sent for review", onDone: () => setSelected(new Set()) });
  const preDelivery = useAction(() => api.post(`${base}/pre-delivery`), { success: "Sent to Finance for the pre-delivery payment" });
  const cancel = useAction((reason: string) => api.post(`${base}/cancel`, { reason }), { success: "Request cancelled" });

  // Stepper: agent statuses (Client Inputs, Third Party, …) sit on the Work In Progress step.
  const onPath = r.path.findIndex((p) => p.code === code);
  const cur = onPath >= 0 ? onPath : r.path.findIndex((p) => p.code === "in_progress");
  const steps: Step[] = r.path.map((p, i) => ({
    label: p.name,
    state: code === "completed" || i < cur ? "done" : i === cur && !closed ? (waiting ? "waiting" : "current") : "todo",
    sub: i === cur && !closed ? `${onPath < 0 ? `${r.status.name} · ` : ""}Pending with ${r.pending_with === "agent" && !r.assignee ? r.team.name : PENDING_LABEL[r.pending_with]}` : undefined,
  }));

  return (
    <PageShell crumbs={[{ label: "My work", href: "/work" }, { label: r.number }]} title={r.service_name}
      subtitle={<>{r.number} · {r.customer.name} · submitted {date(r.submitted_at)}</>}
      actions={
        <>
          <Chip tone={closed ? "success" : PENDING_TONE[r.pending_with]} className="px-3 py-1 text-sm">{r.status.name}</Chip>
          {!closed && <PendingChip value={r.pending_with} team={r.assignee ? undefined : r.team.name} />}
          <Button variant="outline" onClick={() => setDrawer({ view: "list" })}>
            <MessageSquare /> Tickets{openTickets > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{openTickets}</span>}
          </Button>
          {r.me.in_team && !closed && !r.assignee && <Button onClick={() => allocate.mutate(undefined)} disabled={allocate.isPending}>Allocate to me</Button>}
          {r.me.is_lead && !closed && r.team_members.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline">{r.assignee ? r.assignee.name : "Allocate"} <ChevronDown /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Allocate to</DropdownMenuLabel>
                {r.team_members.map((m) => <DropdownMenuItem key={m.id} onSelect={() => allocate.mutate(m.id)}>{m.name}</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {!r.me.is_lead && r.assignee && <span className="text-sm text-muted-foreground">Agent: <b className="text-foreground">{r.assignee.name}</b></span>}
          {r.me.is_agent && r.agent_moves.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button>Change status <ChevronDown /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                {r.agent_moves.map((m) => (
                  <DropdownMenuItem key={m.code} onSelect={() => move.mutate(m.code)} className="flex-col items-start gap-0">
                    <span className="font-medium">{m.name}</span>
                    <span className="text-xs text-muted-foreground">Pending with {PENDING_LABEL[m.pending_with] ?? m.pending_with}{m.pauses_sla ? " · SLA pauses" : ""}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {r.me.is_agent && ["submitted", "estimate", "advance"].includes(code) && (
            <CancelRequest busy={cancel.isPending} onCancel={(reason) => cancel.mutate(reason)} />
          )}
        </>
      }>
      <Card><Stepper steps={steps} /></Card>

      <NextStepFor r={r} workReady={workReady} preDeliveryPaid={preDeliveryPaid} className="mt-4" />

      <div className="mt-2 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <SectionTitle hint={`${r.documents.filter((d) => d.review_state === "reviewed").length} of ${r.documents.length} reviewed`}
            actions={r.me.is_agent && code === "submitted" && (
              <Button size="sm" disabled={docsDone.isPending || r.documents.some((d) => d.review_state !== "reviewed")} onClick={() => docsDone.mutate()}>
                Move to {r.uses.estimate ? "Estimate Approval" : r.uses.advance ? "Advance Payment" : "Work In Progress"}
              </Button>
            )}>Customer documents</SectionTitle>
          <Documents r={r} onIssue={(docId, name) => setDrawer({ view: "new", kind: "external", subject: `${name}: `, documentId: docId })} />

          {(PAYMENT_STATUSES.includes(code) || r.payments.length > 0) && (
            <>
              <SectionTitle>Payments</SectionTitle>
              <Payments r={r} current={payment} />
            </>
          )}

          {pastIntake && (
            <>
              <SectionTitle hint={`${r.work_items.filter((i) => readyStates.includes(i.state)).length} of ${r.work_items.length} done`}
                actions={r.me.is_agent && code === "in_progress" && (
                  <>
                    {r.uses.review && <Button size="sm" variant="outline" disabled={!selected.size || sendReview.isPending} onClick={() => sendReview.mutate()}>Send {selected.size || ""} to review</Button>}
                    {r.uses.pre_delivery && !preDeliveryPaid && <Button size="sm" variant="outline" disabled={!workReady || preDelivery.isPending} onClick={() => preDelivery.mutate()}>Ask for pre-delivery payment</Button>}
                  </>
                )}>Work items</SectionTitle>
              <WorkItems r={r} selected={selected} onTicket={(itemId) => setDrawer({ view: "new", workItemId: itemId, kind: r.me.reviewer ? "internal" : "external" })}
                onSelect={(itemId, on) => { const n = new Set(selected); if (on) n.add(itemId); else n.delete(itemId); setSelected(n); }} />
            </>
          )}

          {code === "review" && <ReviewPanel r={r} onTicket={(tid) => setDrawer({ view: "thread", id: tid })} />}

          {r.me.is_agent && code === "in_progress" && workReady && (!r.uses.pre_delivery || preDeliveryPaid) && <Delivery r={r} />}

          {r.delivered_at && (
            <>
              <SectionTitle hint={dateTime(r.delivered_at)}>Delivered</SectionTitle>
              <Card>
                {r.delivery_message && <p className="mb-3 text-sm whitespace-pre-line">{r.delivery_message}</p>}
                <ul className="space-y-1.5">{r.work_items.flatMap((i) => i.files.filter((f) => f.delivered)).map((f) => <li key={f.link_id}><FileLink file={f} /></li>)}</ul>
              </Card>
            </>
          )}
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6">
          <Card title="Customer" subtitle={r.customer.number}>
            <Facts className="sm:grid-cols-1" items={[["Name", r.customer.name], ["Type", KIND_LABEL[r.customer.kind]], ["Email", r.customer.email],
              ["Phone", r.customer.phone], ["PAN", r.customer.pan], ["GSTIN", r.customer.gstin]]} />
          </Card>
          <Card title="Request">
            <Facts className="sm:grid-cols-1" items={[...r.answers.map((a) => [a.label, a.value] as [string, string]),
              ["Urgency", r.urgency], ["Team", r.team.name], ["SLA", <SlaBadge key="sla" sla={r.sla} />],
              ["Due", r.sla.due_at ? dateTime(r.sla.due_at) : null]]} />
            {r.note && <p className="mt-3 rounded-lg bg-muted/60 p-3 text-sm whitespace-pre-line">{r.note}</p>}
          </Card>
          <Card title="History" bodyClassName="max-h-[420px] overflow-y-auto">
            <ol className="space-y-3">
              {r.history.map((e, i) => (
                <li key={i} className="text-sm">
                  <div>{e.summary}</div>
                  <div className="text-xs text-muted-foreground">{e.by} · {dateTime(e.at)}</div>
                </li>
              ))}
            </ol>
          </Card>
        </aside>
      </div>

      <TicketsDrawer r={r} state={drawer} onState={setDrawer} />
    </PageShell>
  );
}

function NextStepFor({ r, workReady, preDeliveryPaid, className }: { r: StaffRequest; workReady: boolean; preDeliveryPaid: boolean; className?: string }) {
  const c = r.status.code;
  const p = r.payments.find((x) => x.id === r.current_payment_id);
  let text: React.ReactNode = null;
  let tone: "info" | "danger" | "success" | "action" = "info";
  if (c === "completed") { text = "This request is completed."; tone = "success"; }
  else if (c === "cancelled") { text = "This request was cancelled."; tone = "success"; }
  else if (c === "submitted" && !r.assignee) text = r.me.in_team ? "Allocate the request to yourself to start reviewing the documents." : `Waiting for someone in ${r.team.name} to pick it up.`;
  else if (c === "submitted") text = r.me.is_agent ? "Check each customer document. Mark it Reviewed, or raise an issue (a ticket to the customer). Then move the request on." : `${r.assignee?.name} is checking the documents.`;
  else if (["estimate", "advance", "pre_delivery", "final_payment"].includes(c)) {
    if (!p && c === "estimate") text = r.me.finance ? "Enter the estimated amount and send it to the customer for approval." : "Waiting for Finance to send the estimate.";
    else if (!p) text = r.me.finance ? "Enter the amount and request the payment from the customer." : "Waiting for Finance to request the payment.";
    else if (c === "estimate") { text = `Estimate of ${money(p.amount)} sent. Waiting for the customer to approve it.`; tone = "danger"; }
    else if (p.state === "requested") { text = `Payment of ${money(p.amount)} requested. Waiting for the customer to pay and record it.`; tone = "danger"; }
    else text = r.me.finance ? `The customer recorded ${p.mode_label} ${p.reference}. Check the bank, then confirm.` : "Finance is checking the customer's payment.";
  } else if (c === "review") text = r.me.reviewer ? "Approve each work item, or ask for changes. Then finish the review." : "With the reviewer.";
  else if (r.pending_with === "customer") { text = "Waiting for the customer. The SLA is paused."; tone = "danger"; }
  else if (r.pending_with === "third_party") { text = `${r.status.name}: waiting on a third party. The SLA is paused.`; tone = "danger"; }
  else if (c === "in_progress" || r.status.kind === "agent") {
    if (!r.me.is_agent) text = `${r.assignee?.name ?? "The agent"} is working on it.`;
    else if (workReady && r.uses.pre_delivery && !preDeliveryPaid) text = "All work is done. Ask Finance for the pre-delivery payment.";
    else if (workReady) text = "All work is done. Pick the files for the customer and deliver.";
    else if (r.uses.review) text = "Work through each item: checklist, files, remarks, then Mark complete. Select completed items and send them to review.";
    else text = "Work through each item: checklist, files, remarks, then Mark complete. When all are complete you can deliver.";
  }
  if (!text) return null;
  return <NextStep tone={tone} className={className}>{text}</NextStep>;
}

function Documents({ r, onIssue }: { r: StaffRequest; onIssue: (docId: string, name: string) => void }) {
  const review = useAction(({ doc, state }: { doc: string; state: string }) => api.post(`/work/requests/${r.id}/documents/${doc}/review`, { state }));
  const editable = r.me.is_agent && r.status.code === "submitted";
  return (
    <Card bodyClassName="p-0">
      <ul className="divide-y">
        {r.documents.length === 0 && <li className="px-5 py-4 text-sm text-muted-foreground">This service asks for no documents.</li>}
        {r.documents.map((d) => {
          const [label, tone] = DOC_STATE[d.review_state];
          return (
            <li key={d.id} className="flex flex-wrap items-start gap-3 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-medium">{d.name}{!d.required && <span className="text-xs font-normal text-muted-foreground">optional</span>}</div>
                {d.explanation && <p className="text-xs text-muted-foreground">{d.explanation}</p>}
                <div className="mt-1 flex flex-col gap-1">
                  {d.files.length ? d.files.map((f) => <FileLink key={f.id} file={f} type={f.document_type} />) : <span className="text-sm text-muted-foreground">Not uploaded</span>}
                </div>
                {d.reviewed_by && <div className="mt-1 text-xs text-muted-foreground">{d.reviewed_by} · {shortDate(d.reviewed_at)}</div>}
              </div>
              <Chip tone={tone}>{label}</Chip>
              {editable && (
                <div className="flex gap-1.5">
                  {d.review_state !== "reviewed"
                    ? <Button size="sm" variant="outline" onClick={() => review.mutate({ doc: d.id, state: "reviewed" })}>Reviewed</Button>
                    : <Button size="sm" variant="ghost" onClick={() => review.mutate({ doc: d.id, state: "pending" })}>Undo</Button>}
                  <Button size="sm" variant="ghost" className="text-[var(--tone-danger-fg)]" onClick={() => onIssue(d.id, d.name)}>Raise issue</Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Payments({ r, current }: { r: StaffRequest; current: StaffRequest["payments"][number] | undefined }) {
  const base = `/work/requests/${r.id}/payments`;
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [returnNote, setReturnNote] = useState("");
  const request = useAction(() => api.post(`${base}/request`, { amount, note: note || null }), { success: r.status.code === "estimate" ? "Estimate sent" : "Payment requested" });
  const confirm = useAction(() => api.post(`${base}/confirm`), { success: "Payment confirmed" });
  const ret = useAction(() => api.post(`${base}/return`, { note: returnNote }), { success: "Sent back to the customer" });
  const inPayment = PAYMENT_STATUSES.includes(r.status.code);
  return (
    <Card>
      {inPayment && r.me.finance && !current && (
        <form className="mb-4 grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); request.mutate(); }}>
          <Field label="Amount (₹)" required><Input type="number" min="1" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required /></Field>
          <Field label="Note to the customer"><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="What the amount covers" /></Field>
          <Button type="submit" disabled={request.isPending || !amount}>{r.status.code === "estimate" ? "Send estimate" : "Payment Requested"}</Button>
        </form>
      )}
      {inPayment && r.me.finance && current?.state === "reported" && (
        <div className="mb-4 rounded-xl tone-info p-4">
          <div className="text-sm text-foreground">Customer recorded <b>{current.mode_label} {current.reference}</b> on {date(current.paid_on)} for <b>{money(current.amount)}</b>.
            {current.proof_file_id && <> <a className="text-primary underline" href={`/api/v1/files/${current.proof_file_id}`} target="_blank" rel="noreferrer">View proof</a></>}</div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button onClick={() => confirm.mutate()} disabled={confirm.isPending}>Payment confirmed</Button>
            <Input className="max-w-64 bg-card" value={returnNote} onChange={(e) => setReturnNote(e.target.value)} placeholder="Why it was not found" />
            <Button variant="outline" className="bg-card" disabled={returnNote.trim().length < 3 || ret.isPending} onClick={() => ret.mutate()}>Not found in bank</Button>
          </div>
        </div>
      )}
      {r.payments.length === 0 ? <p className="text-sm text-muted-foreground">Nothing sent to the customer yet.</p> : (
        <ul className="divide-y text-sm">
          {r.payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5">
              <span className="w-32 font-medium">{STAGE_LABEL[p.stage]}</span>
              <span className="font-semibold tabular">{money(p.amount)}</span>
              <span className="flex-1 text-muted-foreground">{p.reference ? `${p.mode_label} ${p.reference} · paid ${date(p.paid_on)}` : p.note}</span>
              <Chip tone={p.state === "confirmed" ? "success" : p.state === "reported" ? "info" : "danger"}>
                {p.state === "confirmed" ? `${p.stage === "estimate" ? "Approved" : "Confirmed"} ${shortDate(p.confirmed_at)}` : p.state === "reported" ? "Payment Made" : p.stage === "estimate" ? "Awaiting approval" : "Payment Requested"}</Chip>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ReviewPanel({ r, onTicket }: { r: StaffRequest; onTicket: (ticketId: string) => void }) {
  const base = `/work/requests/${r.id}`;
  const [comments, setComments] = useState<Record<string, string>>({});
  const decide = useAction(({ item, approve }: { item: string; approve: boolean }) =>
    api.post<{ ticket_id: string | null }>(`${base}/work-items/${item}/decision`, { approve, comment: comments[item] || null }),
  { onDone: (res) => res.ticket_id && onTicket(res.ticket_id) });
  const finish = useAction(() => api.post(`${base}/review/finish`), { success: "Review finished" });
  const items = r.work_items.filter((i) => ["review", "approved", "changes"].includes(i.state));
  const open = items.some((i) => i.state === "review");
  return (
    <>
      <SectionTitle hint="partial review: only the items sent are checked"
        actions={r.me.reviewer && <Button size="sm" disabled={open || finish.isPending} onClick={() => finish.mutate()}>Finish review</Button>}>Review</SectionTitle>
      <Card bodyClassName="p-0">
        <ul className="divide-y">
          {items.map((i) => {
            const [label, tone] = ITEM_STATE[i.state];
            return (
              <li key={i.id} className="space-y-2 px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex-1 font-medium">{i.name}</span>
                  <span className="text-xs text-muted-foreground">{i.files.length} file{i.files.length === 1 ? "" : "s"}</span>
                  <Chip tone={tone}>{label}</Chip>
                </div>
                {i.remarks && <p className="text-sm text-muted-foreground">{i.remarks}</p>}
                <div className="flex flex-wrap gap-2">{i.files.map((f) => <span key={f.link_id} className="flex items-center gap-1.5"><Tag>{f.doc_type}</Tag><FileLink file={f} /></span>)}</div>
                {r.me.reviewer && i.state === "review" && (
                  <div className="flex flex-wrap items-start gap-2 pt-1">
                    <Textarea rows={1} className={cn("min-h-9 flex-1")} placeholder="What needs to change (for Ask for changes)" value={comments[i.id] ?? ""}
                      onChange={(e) => setComments({ ...comments, [i.id]: e.target.value })} />
                    <Button size="sm" variant="outline" disabled={!comments[i.id]?.trim() || decide.isPending} onClick={() => decide.mutate({ item: i.id, approve: false })}>Ask for changes</Button>
                    <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ item: i.id, approve: true })}>Approve</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}

function Delivery({ r }: { r: StaffRequest }) {
  const files = r.work_items.flatMap((i) => i.files.map((f) => ({ ...f, item: i.name })));
  const [picked, setPicked] = useState<Set<string>>(() => new Set(files.filter((f) => f.doc_type === "Final document" || f.doc_type === "Acknowledgement").map((f) => f.link_id)));
  const [message, setMessage] = useState(`Your ${r.service_name} is complete. The documents are attached.`);
  const deliver = useAction(() => api.post(`/work/requests/${r.id}/deliver`, { file_ids: [...picked], message }), { success: "Delivered to the customer" });
  return (
    <>
      <SectionTitle hint={`${picked.size} file${picked.size === 1 ? "" : "s"} for the customer`}>Delivery</SectionTitle>
      <Card>
        <ul className="space-y-1.5">
          {files.map((f) => (
            <li key={f.link_id}>
              <label className="flex items-center gap-2.5 text-sm">
                <input type="checkbox" checked={picked.has(f.link_id)} onChange={(e) => {
                  const n = new Set(picked); if (e.target.checked) n.add(f.link_id); else n.delete(f.link_id); setPicked(n);
                }} />
                <span className="min-w-0 flex-1 truncate">{f.filename} <span className="text-xs text-muted-foreground">· {f.item} · {f.doc_type}</span></span>
                <span className={cn("text-xs", picked.has(f.link_id) ? "text-[var(--tone-success-fg)]" : "text-muted-foreground")}>{picked.has(f.link_id) ? "Shared with customer" : "Internal"}</span>
              </label>
            </li>
          ))}
        </ul>
        <Field label="Message to the customer" className="mt-4"><Textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={4000} /></Field>
        <div className="mt-4 flex items-center justify-end gap-3">
          <span className="text-xs text-muted-foreground">{r.uses.final ? "Goes to Final Payment next." : "Completes the request."}</span>
          <Button disabled={!picked.size || deliver.isPending} onClick={() => deliver.mutate()}>Deliver</Button>
        </div>
      </Card>
    </>
  );
}

function CancelRequest({ onCancel, busy }: { onCancel: (reason: string) => void; busy: boolean }) {
  const [reason, setReason] = useState("");
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="ghost" className="text-[var(--tone-danger-fg)]">Cancel request</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel this request?</DialogTitle>
          <DialogDescription>The customer is told, with the reason you give.</DialogDescription>
        </DialogHeader>
        <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Reason" />
        <DialogFooter>
          <Button variant="destructive" disabled={reason.trim().length < 3 || busy} onClick={() => onCancel(reason.trim())}>Cancel request</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
