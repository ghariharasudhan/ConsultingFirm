"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Loader2, MessageSquare } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Chip, FileLink, OriginChip, PENDING_TONE, PendingChip, SlaBadge, Tag } from "@/components/shared/bits";
import { Card, Field, ListDetail, NextStep, PageShell, Row, Rows, type Step, Stepper, ViewOnly } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { TypedUpload } from "@/components/shared/typed-upload";
import { SourceSelect } from "@/components/work/customer-drawer";
import { type DrawerState, TicketsDrawer } from "@/components/work/tickets-drawer";
import { FinanceAction } from "@/components/work/finance-action";
import { PaymentList } from "@/components/work/payment-list";
import { ITEM_STATE, WorkItems } from "@/components/work/work-items";
import { useAction } from "@/hooks/use-action";
import { api, formData } from "@/lib/api";
import { date, dateTime, KIND_LABEL, money, PENDING_LABEL, shortDate } from "@/lib/format";
import type { StaffRequest, Tone } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAYMENT_STATUSES = ["estimate", "advance", "pre_delivery", "final_payment"];
type Doc = StaffRequest["documents"][number];
/** Same rule as the server: required ones received, and everything received reviewed. */
const docReady = (d: Doc) => (d.files.length ? d.review_state === "reviewed" : !d.required && d.review_state !== "issue");
const docsReady = (r: StaffRequest) => r.documents.every(docReady);
const afterDocuments = (r: StaffRequest) => (r.uses.estimate ? "Estimate Approval" : r.uses.advance ? "Advance Payment" : "Work In Progress");
/** The latest ticket to the customer about a document; an open one comes first. */
const docTicket = (r: StaffRequest, d: Doc) => {
  const all = r.tickets.filter((t) => t.kind === "external" && t.document_id === d.id);
  return all.findLast((t) => t.state !== "closed") ?? all.at(-1);
};

/** Where a document stands, in words, and what that means for the person reviewing it. */
function docStatus(r: StaffRequest, d: Doc): { label: string; tone: Tone; note?: string } {
  const t = docTicket(r, d);
  if (d.files.length && d.review_state === "reviewed") return { label: "Reviewed", tone: "success" };
  if (t?.state === "pending_customer") {
    const asked = t.messages.findLast((m) => m.side === "staff")?.body;
    return { label: "Waiting for customer", tone: "danger", note: asked && `Asked the customer: “${asked}”` };
  }
  if (t?.state === "pending_agent") {
    return d.review_state === "issue" ? { label: "Customer replied", tone: "action", note: "Read the reply in the ticket, then decide." }
      : d.files.length ? { label: "To review", tone: "action", note: `A file came in after ${t.number} was raised.` } : { label: "Not received", tone: "muted" };
  }
  if (!d.files.length) return d.required ? { label: "Not received", tone: "action", note: "Required. The request cannot move on without it." } : { label: "Not received", tone: "muted", note: "Optional. The request can move on without it." };
  return { label: "To review", tone: "action", note: t && `${t.number} is closed. Check the file and decide.` };
}

export default function Workspace() {
  const { id } = useParams<{ id: string }>();
  const { data: r, isError } = useQuery({ queryKey: ["work", "request", id], queryFn: () => api.get<StaffRequest>(`/work/requests/${id}`) });
  const [drawer, setDrawer] = useState<DrawerState>(null);
  /** Completed work items the agent keeps back from the next review. */
  const [held, setHeld] = useState<Set<string>>(new Set());
  if (isError) return <PageShell title="Request not found"><Link href="/work" className="text-primary underline">My work</Link></PageShell>;
  if (!r) return <Loader2 className="mx-auto mt-10 size-6 animate-spin text-muted-foreground" />;
  return <Screen key={r.id} r={r} drawer={drawer} setDrawer={setDrawer} held={held} setHeld={setHeld} />;
}

type TabKey = "documents" | "work" | "review" | "payments" | "request" | "history";

/** Where the work is now, so the screen opens there: Submitted on the documents, Work In Progress on the work items.
 *  People who only do Finance always start on the payments. */
function homeTab(r: StaffRequest): TabKey {
  const code = r.status.code;
  if (onlyFinance(r) || PAYMENT_STATUSES.includes(code)) return "payments";
  if (code === "submitted" || code === "cancelled") return "documents";
  return code === "review" ? "review" : "work";
}
const onlyFinance = (r: StaffRequest) => r.me.finance && !r.me.is_lead && !r.me.in_team && !r.me.reviewer;

/** All the work is complete but nothing is attached. Same rule as the server: approved items are locked, so add the file first. */
const needsFile = (r: StaffRequest) => r.work_items.every((i) => i.state === "complete" || i.state === "approved") && !r.work_items.some((i) => i.files.length);
const reviewerNames = (r: StaffRequest) => (r.reviewers.length && r.reviewers.length <= 3 ? r.reviewers.join(" or ") : "a reviewer");

/** Why the viewer can only read a tab now, or null when they can work in it (or it is only information). Mirrors the server's rules. */
function viewOnly(r: StaffRequest, tab: TabKey): string | null {
  const code = r.status.code;
  if (tab === "request" || tab === "history" || code === "completed" || code === "cancelled") return null;
  if (!r.assignee) return "The request is not allocated yet. Work starts after someone in the team takes it.";
  const agent = r.assignee.name;
  const before = ["submitted", "estimate", "advance"].includes(code);
  if (tab === "documents") return code === "submitted" && !r.me.is_agent ? `${agent} is reviewing the documents.` : null;
  if (tab === "work") {
    if (r.delivered_at) return null;
    if (before) return `Work starts once the documents are reviewed${r.uses.estimate || r.uses.advance ? " and the customer has approved or paid" : ""}. These are the steps.`;
    if (!r.me.is_agent) return `${agent} works on these.`;
    return code === "in_progress" ? null : `The request is at ${r.status.name}. Work continues when it is back at Work In Progress.`;
  }
  if (tab === "review") {
    if (code !== "review") return "The review starts when the agent sends completed work for review.";
    return r.me.reviewer ? null : "The reviewer checks these.";
  }
  if (!r.me.finance) return "Finance handles the estimate and payments.";
  return PAYMENT_STATUSES.includes(code) ? null : "Nothing for Finance to do at this stage.";
}

/** One tab's content. Hidden tabs stay mounted, so half-typed text is kept. */
function Panel({ r, id, active, children }: { r: StaffRequest; id: TabKey; active: TabKey; children: React.ReactNode }) {
  const why = viewOnly(r, id);
  return <div hidden={id !== active}><div className="space-y-4">{why && <ViewOnly>{why}</ViewOnly>}{children}</div></div>;
}

/** A lead gives the request to someone in the team. */
function AllocateMenu({ r, label, onPick }: { r: StaffRequest; label: string; onPick: (memberId: string) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="outline">{label} <ChevronDown /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Allocate to</DropdownMenuLabel>
        {r.team_members.map((m) => <DropdownMenuItem key={m.id} onSelect={() => onPick(m.id)}>{m.name}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Info({ label, value }: { label: string; value: string | null | undefined }) {
  return <Row label={label}><span className="text-sm break-words whitespace-pre-line">{value || "—"}</span></Row>;
}

function Screen({ r, drawer, setDrawer, held, setHeld }: {
  r: StaffRequest; drawer: DrawerState; setDrawer: (d: DrawerState) => void; held: Set<string>; setHeld: (s: Set<string>) => void;
}) {
  const base = `/work/requests/${r.id}`;
  const code = r.status.code;
  const closed = code === "completed" || code === "cancelled";
  const waiting = r.pending_with === "customer" || r.pending_with === "third_party";
  const openTickets = r.tickets.filter((t) => t.state !== "closed").length;
  const readyStates = r.uses.review ? ["approved"] : ["complete", "approved"];
  const workReady = r.work_items.length > 0 && r.work_items.every((i) => readyStates.includes(i.state));
  const preDeliveryPaid = r.payments.some((p) => p.stage === "pre_delivery" && p.state === "confirmed");
  const canGive = r.me.is_lead && !closed && r.team_members.length > 0;

  // A picked tab holds until the request moves to a stage that is worked on in another tab.
  const home = homeTab(r);
  const [picked, setPicked] = useState<{ stage: TabKey; tab: TabKey } | null>(null);
  const tab = picked?.stage === home ? picked.tab : home;
  const received = r.documents.filter((d) => d.files.length);
  const tabs: { id: TabKey; label: string; meta: string; count?: number }[] = [
    { id: "documents", label: code === "submitted" ? "Review customer documents" : "Customer documents",
      meta: `${received.length} of ${r.documents.length} received, ${received.filter((d) => d.review_state === "reviewed").length} reviewed` },
    { id: "work", label: "Work in progress", meta: `${r.work_items.filter((i) => readyStates.includes(i.state)).length} of ${r.work_items.length} done` },
    ...(r.uses.review ? [{ id: "review" as const, label: "Review", meta: "Checked before delivery", count: r.work_items.filter((i) => i.state === "review").length }] : []),
    { id: "payments", label: "Payments", meta: "Estimate and payments", count: r.payments.length },
    { id: "request", label: "Request and customer", meta: "Answers and contact details" },
    { id: "history", label: "History", meta: "Who did what, and when" },
  ];

  const allocate = useAction((assignee_id?: string) => api.post(`${base}/allocate`, { assignee_id }), { success: "Allocated" });
  const move = useAction((c: string) => api.post(`${base}/status`, { code: c }), { success: "Status changed" });
  const docsDone = useAction(() => api.post(`${base}/documents-done`), { success: "Moved on" });
  const completed = r.uses.review && r.me.is_agent && code === "in_progress" ? r.work_items.filter((i) => i.state === "complete") : [];
  const choose = completed.length > 1;
  const toSend = completed.filter((i) => !choose || !held.has(i.id));
  const canSend = toSend.length > 0 && !needsFile(r) && r.reviewers.length > 0;
  const canFinishReview = r.me.reviewer && code === "review" && !r.work_items.some((i) => i.state === "review");
  const finishReview = useAction(() => api.post(`${base}/review/finish`), { success: "Review finished" });
  const sendReview = useAction(() => api.post(`${base}/review/send`, { item_ids: toSend.map((i) => i.id) }),
    { success: "Sent for review", onDone: () => setHeld(new Set()) });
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
      subtitle={<span className="flex flex-wrap items-center gap-2"><span>{r.number} · {r.customer.name} · submitted {date(r.submitted_at)}</span><SlaBadge sla={r.sla} /></span>}
      actions={
        <>
          <Chip tone={closed ? "success" : PENDING_TONE[r.pending_with]} className="px-3 py-1 text-sm">{r.status.name}</Chip>
          {!closed && <PendingChip value={r.pending_with} team={r.assignee ? undefined : r.team.name} />}
          {!onlyFinance(r) && (
            <Button variant="outline" onClick={() => setDrawer({ view: "list" })}>
              <MessageSquare /> Tickets{openTickets > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{openTickets}</span>}
            </Button>
          )}
          {r.assignee && canGive && <AllocateMenu r={r} label={r.assignee.name} onPick={(m) => allocate.mutate(m)} />}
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
      <Card className="mb-4"><Stepper steps={steps} /></Card>
      <NextStepFor r={r} workReady={workReady} preDeliveryPaid={preDeliveryPaid} className="mb-4"
        actions={!closed && !r.assignee && (r.me.in_team || canGive) && <>
          {r.me.in_team && <Button onClick={() => allocate.mutate(undefined)} disabled={allocate.isPending}>Allocate to me</Button>}
          {canGive && <AllocateMenu r={r} label="Allocate to team" onPick={(m) => allocate.mutate(m)} />}
        </> || (r.me.is_agent && code === "submitted" && docsReady(r) && (
          <Button disabled={docsDone.isPending} onClick={() => docsDone.mutate()}>Move to {afterDocuments(r)}</Button>
        )) || (canSend && (
          <Button disabled={sendReview.isPending} onClick={() => sendReview.mutate()}>Send {choose ? `${toSend.length} ` : ""}for review</Button>
        )) || (canFinishReview && (
          <Button disabled={finishReview.isPending} onClick={() => finishReview.mutate()}>Finish review</Button>
        )) || (r.me.is_agent && code === "in_progress" && workReady && r.uses.pre_delivery && !preDeliveryPaid && (
          <Button disabled={preDelivery.isPending} onClick={() => preDelivery.mutate()}>Ask for pre-delivery payment</Button>
        ))} sending={toSend.length} />

      <ListDetail label="Request sections" items={tabs.map((t) => ({ ...t, locked: !!viewOnly(r, t.id) }))} selectedId={tab} onSelect={(t) => setPicked({ stage: home, tab: t })}>
        <Panel r={r} id="documents" active={tab}>
          <Documents r={r} onIssue={(docId, name) => setDrawer({ view: "new", kind: "external", subject: `${name}: `, documentId: docId })}
            onTicket={onlyFinance(r) ? undefined : (ticketId) => setDrawer({ view: "thread", id: ticketId })} />
        </Panel>

        <Panel r={r} id="work" active={tab}>
          {choose && <p className="text-sm text-muted-foreground">Ticked items go to the reviewer when you press <b>Send for review</b>. Untick one to keep it back.</p>}
          <WorkItems r={r} choose={choose} selected={new Set(toSend.map((i) => i.id))} onTicket={(itemId) => setDrawer({ view: "new", workItemId: itemId, kind: r.me.reviewer ? "internal" : "external" })}
            onSelect={(itemId, on) => { const n = new Set(held); if (on) n.delete(itemId); else n.add(itemId); setHeld(n); }} />
          {r.me.is_agent && code === "in_progress" && workReady && (!r.uses.pre_delivery || preDeliveryPaid) && <Delivery r={r} />}
          {r.delivered_at && (
            <Card title="Delivered" subtitle={dateTime(r.delivered_at)}>
              {r.delivery_message && <p className="mb-3 text-sm whitespace-pre-line">{r.delivery_message}</p>}
              <ul className="space-y-1.5">{r.work_items.flatMap((i) => i.files.filter((f) => f.delivered)).map((f) => <li key={f.link_id}><FileLink file={f} /></li>)}</ul>
            </Card>
          )}
        </Panel>

        {r.uses.review && <Panel r={r} id="review" active={tab}><ReviewPanel r={r} onTicket={(tid) => setDrawer({ view: "thread", id: tid })} /></Panel>}

        <Panel r={r} id="payments" active={tab}>
          {r.me.finance && <FinanceAction key={`${code}-${r.current_payment_id}-${r.payments.find((p) => p.id === r.current_payment_id)?.state}`} r={r} />}
          <Card title="Estimate and payments so far"><PaymentList payments={r.payments} /></Card>
        </Panel>

        <Panel r={r} id="request" active={tab}>
          <Card title="Request" subtitle={r.number} bodyClassName="p-0">
            <Rows>
              <Row label="Created by"><span className="inline-flex items-center gap-1.5 text-sm"><OriginChip origin={r.origin} />{r.origin.name}</span></Row>
              {r.origin.source && <Info label="Received by" value={r.origin.source} />}
              {r.answers.map((a) => <Info key={a.label} label={a.label} value={a.value} />)}
              <Info label="Urgency" value={r.urgency} />
              <Info label={r.origin.by === "staff" ? "What the customer asked for" : "Customer's note"} value={r.note} />
              <Info label="Team" value={r.team.name} />
              <Info label="Agent" value={r.assignee?.name ?? "Not allocated"} />
              <Info label="Due" value={r.sla.due_at ? dateTime(r.sla.due_at) : null} />
            </Rows>
          </Card>
          <Card title="Customer" subtitle={r.customer.number} bodyClassName="p-0"
            actions={<Link href={`/work/customers/${r.customer.id}`} className="text-sm font-medium text-link hover:underline">Open customer</Link>}>
            <Rows>
              <Info label="Name" value={r.customer.name} />
              <Info label="Type" value={KIND_LABEL[r.customer.kind]} />
              <Info label="Email" value={r.customer.email} />
              <Info label="Phone" value={r.customer.phone} />
              <Info label="PAN" value={r.customer.pan} />
              <Info label="GSTIN" value={r.customer.gstin} />
            </Rows>
          </Card>
        </Panel>

        <Panel r={r} id="history" active={tab}>
          <Card title="History" subtitle="Newest first" bodyClassName="p-0">
            <Rows empty="Nothing yet.">
              {r.history.map((e, i) => (
                <li key={i} className="px-5 py-3 text-sm">{e.summary}<div className="text-xs text-muted-foreground">{e.by} · {dateTime(e.at)}</div></li>
              ))}
            </Rows>
          </Card>
        </Panel>
      </ListDetail>

      <TicketsDrawer r={r} state={drawer} onState={setDrawer} />
    </PageShell>
  );
}

function NextStepFor({ r, workReady, preDeliveryPaid, className, actions, sending }: { actions?: React.ReactNode; sending: number; r: StaffRequest; workReady: boolean; preDeliveryPaid: boolean; className?: string }) {
  const c = r.status.code;
  const p = r.payments.find((x) => x.id === r.current_payment_id);
  const toReview = r.documents.filter((d) => d.files.length > 0 && d.review_state !== "reviewed" && docTicket(r, d)?.state !== "pending_customer").length;
  let text: React.ReactNode = null;
  let tone: "info" | "danger" | "success" | "action" = "info";
  if (c === "completed") { text = "This request is completed."; tone = "success"; }
  else if (c === "cancelled") { text = "This request was cancelled."; tone = "success"; }
  else if (c === "submitted" && !r.assignee) {
    // Only a lead can give it to someone else.
    if (r.me.in_team) text = `Allocate the request to yourself${r.me.is_lead ? " or to your team" : ""} to start reviewing the documents.`;
    else if (actions) text = `Allocate the request to someone in ${r.team.name} to start reviewing the documents.`;
    else text = `Waiting for someone in ${r.team.name} to pick it up.`;
    if (actions) tone = "action";
  } else if (c === "submitted" && r.me.is_agent && docsReady(r)) {
    const open = r.tickets.filter((t) => t.kind === "external" && t.state !== "closed").map((t) => t.number);
    text = `${r.documents.some((d) => d.files.length) ? "Every document received is reviewed." : "There are no documents to review."} Move the request to ${afterDocuments(r)}.${open.length ? ` Still open with the customer: ${open.join(", ")}.` : ""}`;
    tone = "action";
  } else if (c === "submitted" && r.pending_with === "customer") {
    text = `Waiting for the customer to answer ${r.tickets.filter((t) => t.kind === "external" && t.state === "pending_customer").map((t) => t.number).join(", ")}. The SLA is paused.${r.me.is_agent && toReview > 0 ? " Meanwhile, review the other documents." : ""}`;
    tone = "danger";
  } else if (c === "submitted") text = r.me.is_agent ? (toReview > 0 ? `${toReview === 1 ? "1 document is" : `${toReview} documents are`} waiting for your review. Open the file, then choose Mark as reviewed or Raise issue.` : "A required document is missing. Ask the customer for it, or add the file if you already have it.") : `${r.assignee?.name} is checking the documents.`;
  else if (["estimate", "advance", "pre_delivery", "final_payment"].includes(c)) {
    if (!p && c === "estimate") text = r.me.finance ? "Send the estimate to the customer, under Payments." : "Waiting for Finance to send the estimate.";
    else if (!p) text = r.me.finance ? "Request the payment from the customer, under Payments." : "Waiting for Finance to request the payment.";
    else if (c === "estimate") { text = `Estimate of ${money(p.amount)} sent. Waiting for the customer to approve it.`; tone = "danger"; }
    else if (p.state === "requested") { text = <>Payment of {money(p.amount)} requested. Waiting for the customer to pay and record it.{p.returned_note && <> Last payment sent back: {p.returned_note}</>}</>; tone = "danger"; }
    else text = r.me.finance ? "The customer recorded a payment. Find it in the bank and acknowledge it, under Payments." : "Finance is checking the customer's payment.";
  } else if (c === "review") {
    const left = r.work_items.filter((i) => i.state === "review");
    const agent = r.assignee?.name ?? "the agent";
    if (r.me.reviewer && left.length) { text = `${left.length === 1 ? "1 work item is" : `${left.length} work items are`} waiting for your review. Check the files, then Approve or Ask for changes.`; tone = "action"; }
    else if (r.me.reviewer) { text = `Every work item is decided. Finish the review to send the request back to ${agent}.`; tone = "action"; }
    else text = `${left.length ? `Sent for review: ${left.map((i) => i.name).join(", ")}. ` : ""}Waiting for ${reviewerNames(r)} to finish the review.${r.me.is_agent ? " There is nothing for you to do until then." : ""}`;
  } else if (r.pending_with === "customer") { text = "Waiting for the customer. The SLA is paused."; tone = "danger"; }
  else if (r.pending_with === "third_party") { text = `${r.status.name}: waiting on a third party. The SLA is paused.`; tone = "danger"; }
  else if (c === "in_progress" || r.status.kind === "agent") {
    if (!r.me.is_agent) text = `${r.assignee?.name ?? "The agent"} is working on it.`;
    else if (workReady && r.uses.pre_delivery && !preDeliveryPaid) text = "All work is done. Ask Finance for the pre-delivery payment.";
    else if (workReady) text = "All work is done. Pick the files for the customer and deliver.";
    else if (r.uses.review) {
      const completed = r.work_items.filter((i) => i.state === "complete").length;
      const changes = r.work_items.filter((i) => i.state === "changes").map((i) => i.name);
      const rest = r.work_items.filter((i) => i.state === "open" || i.state === "changes").length;
      tone = completed ? "action" : changes.length ? "danger" : "info";
      if (!completed) text = changes.length ? `The reviewer asked for changes: ${changes.join(", ")}. Read the comment under Tickets, correct the work, then press Mark complete again.`
        : "Work through each item: tick the checklist, add files and remarks, then press Mark complete. After that you can send it for review.";
      else if (needsFile(r)) text = "The work is marked complete, but there is no file for the customer. Open a work item, press Reopen, upload the file and press Mark complete. Then you can send it for review.";
      else if (!r.reviewers.length) text = "The work is ready for review, but nobody can review it. Ask an administrator to give another person the Review permission.";
      else if (!sending) text = "Tick at least one completed work item to send it for review.";
      else if (rest) text = `${completed === 1 ? "1 completed work item is" : `${completed} completed work items are`} not sent for review yet. Send now, or finish the other ${rest} first.`;
      else text = `The work is complete, but not sent for review yet. Send it to ${reviewerNames(r)}.`;
    }
    else text = "Work through each item: checklist, files, remarks, then Mark complete. When all are complete you can deliver.";
  }
  if (!text) return null;
  return (
    <NextStep tone={tone} className={className}>
      {actions ? <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-md font-medium">{text}</span><div className="flex flex-wrap gap-2">{actions}</div></div> : text}
    </NextStep>
  );
}

function Documents({ r, onIssue, onTicket }: { r: StaffRequest; onIssue: (docId: string, name: string) => void; onTicket?: (ticketId: string) => void }) {
  const review = useAction(({ doc, state }: { doc: string; state: string }) => api.post(`/work/requests/${r.id}/documents/${doc}/review`, { state }));
  const editable = r.me.is_agent && r.status.code === "submitted";
  return (
    <Card title="Customer documents" subtitle="What the service asks for, and what the customer sent" bodyClassName="p-0">
      <ul className="divide-y">
        {r.documents.length === 0 && <li className="px-5 py-4 text-sm text-muted-foreground">This service asks for no documents.</li>}
        {r.documents.map((d) => {
          const { label, tone, note } = docStatus(r, d);
          const ticket = docTicket(r, d);
          const open = ticket && ticket.state !== "closed";
          const reviewed = d.files.length > 0 && d.review_state === "reviewed";
          const set = (state: string) => review.mutate({ doc: d.id, state });
          return (
            <li key={d.id} className="space-y-3 px-5 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 font-medium">{d.name}{!d.required && <span className="text-xs font-normal text-muted-foreground">optional</span>}<Chip tone={tone} dot>{label}</Chip></div>
                {d.explanation && <p className="text-xs text-muted-foreground">{d.explanation}</p>}
                {note && <p className="mt-1 line-clamp-2 text-sm">{note}</p>}
                <div className="mt-1 flex flex-col gap-1">
                  {d.files.length ? d.files.map((f) => <FileLink key={f.id} file={f} type={f.document_type} />) : <span className="text-sm text-muted-foreground">No file yet</span>}
                </div>
                {r.me.is_agent && !r.closed_at && !r.delivered_at && <ReceivedFile r={r} doc={d} />}
                {d.reviewed_by && d.files.length > 0 && <div className="mt-1 text-xs text-muted-foreground">{d.reviewed_by} · {shortDate(d.reviewed_at)}</div>}
              </div>
              {(editable || (ticket && onTicket)) && (
                <div className="flex flex-wrap gap-2">
                  {editable && d.files.length > 0 && !reviewed && <Button size="sm" variant={ticket?.state === "pending_customer" ? "outline" : "default"} disabled={review.isPending} onClick={() => set("reviewed")}><Check /> Mark as reviewed</Button>}
                  {editable && !open && !reviewed && <Button size="sm" variant="outline" onClick={() => onIssue(d.id, d.name)}><MessageSquare /> {d.files.length ? "Raise issue" : "Ask customer"}</Button>}
                  {editable && !d.files.length && !d.required && d.review_state === "issue" && <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => set("pending")}>Continue without it</Button>}
                  {ticket && onTicket && <Button size="sm" variant="outline" onClick={() => onTicket(ticket.id)}><MessageSquare /> Open ticket {ticket.number}</Button>}
                  {editable && reviewed && <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => set("pending")}>Undo review</Button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** The customer sent a file outside the portal: the agent adds it here and says how it came. */
function ReceivedFile({ r, doc }: { r: StaffRequest; doc: StaffRequest["documents"][number] }) {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState("");
  const add = useAction(async ({ files, type }: { files: File[]; type: string }) => {
    for (const file of files) await api.form(`/work/requests/${r.id}/documents/${doc.id}/files`, formData({ file, document_type: type, source }));
  }, { success: "Added", onDone: () => setOpen(false) });
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="mt-1 text-xs font-medium text-link hover:underline">+ Add a file received by WhatsApp, email…</button>;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <SourceSelect wrapperClassName="w-44" aria-label={`How ${doc.name} was received`} value={source} onChange={(e) => setSource(e.target.value)} />
      {source ? <TypedUpload types={doc.types} name={doc.name} label="Choose file" busy={add.isPending} onFiles={(files, type) => add.mutate({ files, type: type.code })} />
        : <span className="text-xs text-muted-foreground">Say how you received it first.</span>}
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
    </div>
  );
}

function ReviewPanel({ r, onTicket }: { r: StaffRequest; onTicket: (ticketId: string) => void }) {
  const base = `/work/requests/${r.id}`;
  const [comments, setComments] = useState<Record<string, string>>({});
  const decide = useAction(({ item, approve }: { item: string; approve: boolean }) =>
    api.post<{ ticket_id: string | null }>(`${base}/work-items/${item}/decision`, { approve, comment: comments[item] || null }),
  { onDone: (res) => res.ticket_id && onTicket(res.ticket_id) });
  const items = r.work_items.filter((i) => ["review", "approved", "changes"].includes(i.state));
  return (
      <Card title="Review" subtitle="Only the work items sent for review are checked" bodyClassName="p-0">
        <ul className="divide-y">
          {!items.length && <li className="px-5 py-4 text-sm text-muted-foreground">Nothing sent for review yet.</li>}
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
  );
}

function Delivery({ r }: { r: StaffRequest }) {
  const files = r.work_items.flatMap((i) => i.files.map((f) => ({ ...f, item: i.name })));
  const [picked, setPicked] = useState<Set<string>>(() => new Set(files.filter((f) => f.doc_type === "Final document" || f.doc_type === "Acknowledgement").map((f) => f.link_id)));
  const [message, setMessage] = useState(`Your ${r.service_name} is complete. The documents are attached.`);
  const deliver = useAction(() => api.post(`/work/requests/${r.id}/deliver`, { file_ids: [...picked], message }), { success: "Delivered to the customer" });
  return (
      <Card title="Delivery" subtitle={`${picked.size} file${picked.size === 1 ? "" : "s"} for the customer`}>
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
  );
}

function CancelRequest({ onCancel, busy }: { onCancel: (reason: string) => void; busy: boolean }) {
  const [reason, setReason] = useState("");
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="outline" className="text-[var(--tone-danger-fg)]">Cancel request</Button></DialogTrigger>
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
