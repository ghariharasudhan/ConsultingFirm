"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check, CheckCircle2, CircleDot, Eye, FilePlus2, FileText, Loader2, Lock, MessageSquarePlus, RotateCcw, Send, Upload, X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Chip, StatusChip } from "@/components/shared/bits";
import { FileDrop } from "@/components/shared/file-drop";
import { QueryThread } from "@/components/shared/query-thread";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";
import { api, errorMessage } from "@/lib/api";
import { date, dateTime, fileSize, label, modeLabel, money, relative } from "@/lib/format";
import type { DocFile, RequestDoc, StaffRequestDetail as R } from "@/lib/types";
import { cn } from "@/lib/utils";

const base = (r: R) => `/work/requests/${r.id}`;

/* ------------------------------------------------------------------ documents */

export function DocumentsPanel({ r, canWork }: { r: R; canWork: boolean }) {
  const [preview, setPreview] = useState<{ doc: RequestDoc; file: DocFile } | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const add = useAction(() => api.post(`${base(r)}/documents`, { name, description: desc || null }), {
    success: "Customer asked for the document", onDone: () => { setAdding(false); setName(""); setDesc(""); },
  });
  const received = r.documents.filter((d) => d.status === "received").length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {r.documents.filter((d) => d.status === "verified").length}/{r.documents.length} verified
          {received > 0 && <> · <strong className="text-foreground">{received} to review</strong></>}
        </p>
        {canWork && <Button size="sm" variant="outline" onClick={() => setAdding((v) => !v)}><FilePlus2 /> Request document</Button>}
      </div>
      {adding && (
        <div className="grid gap-2 rounded-lg border bg-muted/40 p-3 sm:grid-cols-[1fr_1.4fr_auto]">
          <Input autoFocus placeholder="Document name, e.g. Rent agreement" value={name} onChange={(e) => setName(e.target.value)} className="h-8" />
          <Input placeholder="Instructions for the customer (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} className="h-8" />
          <Button size="sm" disabled={name.trim().length < 2 || add.isPending} onClick={() => add.mutate()}>Ask customer</Button>
        </div>
      )}
      <div className="overflow-hidden rounded-lg border bg-card">
        <table className="w-full text-[13px]">
          <thead className="border-b bg-muted/50 text-left text-[11.5px] text-muted-foreground">
            <tr><th className="px-3 py-2 font-medium">Document</th><th className="px-3 py-2 font-medium">Files</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2" /></tr>
          </thead>
          <tbody>
            {r.documents.map((d) => <DocRow key={d.id} r={r} d={d} canWork={canWork} onPreview={(file) => setPreview({ doc: d, file })} />)}
          </tbody>
        </table>
      </div>
      <Sheet open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <SheetContent side="right" className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-3xl" data-surface="work">
          {preview && <Preview r={r} doc={r.documents.find((x) => x.id === preview.doc.id) ?? preview.doc} file={preview.file} canWork={canWork} onDone={() => setPreview(null)} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function DocRow({ r, d, canWork, onPreview }: { r: R; d: RequestDoc; canWork: boolean; onPreview: (f: DocFile) => void }) {
  const qc = useQueryClient();
  const current = d.files.filter((f) => f.is_current);
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const f of files) { const fd = new FormData(); fd.append("file", f); await api.form(`${base(r)}/documents/${d.id}/files`, fd); }
    },
    onSuccess: () => { toast.success("Uploaded"); qc.invalidateQueries(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <tr className="border-b align-top last:border-0">
      <td className="px-3 py-2">
        <div className="font-medium">{d.name}{!d.mandatory && <span className="ml-1 text-xs font-normal text-muted-foreground">optional</span>}</div>
        {d.source === "requested" && <Chip tone="violet" className="mt-0.5">Requested</Chip>}
        {d.review_note && <div className="mt-0.5 text-xs text-muted-foreground">Note: {d.review_note}</div>}
      </td>
      <td className="px-3 py-2">
        {current.length ? current.map((f) => (
          <button key={f.id} onClick={() => onPreview(f)} className="flex max-w-[260px] items-center gap-1.5 text-primary hover:underline">
            <FileText className="size-3.5 shrink-0" /><span className="truncate">{f.filename}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground">v{f.version}</span>
          </button>
        )) : <span className="text-muted-foreground">—</span>}
        {d.files.length > current.length && <div className="text-[11px] text-muted-foreground">{d.files.length - current.length} older version(s)</div>}
      </td>
      <td className="px-3 py-2"><StatusChip value={d.status} />
        {d.reviewed_by && <div className="mt-0.5 text-[11px] text-muted-foreground">{d.reviewed_by} · {relative(d.reviewed_at)}</div>}</td>
      <td className="px-3 py-2 text-right whitespace-nowrap">
        {canWork && d.status === "received" && current[0] && <Button size="xs" onClick={() => onPreview(current[0])}><Eye /> Review</Button>}
        {canWork && d.status !== "verified" && (
          <label className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-muted" title="Upload on the customer's behalf">
            {upload.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
            <input type="file" hidden multiple={d.cardinality === "multiple"} onChange={(e) => { upload.mutate(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          </label>
        )}
      </td>
    </tr>
  );
}

function Preview({ r, doc, file, canWork, onDone }: { r: R; doc: RequestDoc; file: DocFile; canWork: boolean; onDone: () => void }) {
  const [note, setNote] = useState("");
  const decide = useAction((verify: boolean) => api.post(`${base(r)}/documents/${doc.id}/${verify ? "verify" : "reject"}`, { note: note || null }), {
    success: "Saved", onDone,
  });
  const isImage = file.content_type.startsWith("image/");
  const isPdf = file.content_type === "application/pdf";
  return (
    <div className="flex h-full flex-col">
      <SheetHeader className="border-b px-4 py-3">
        <SheetTitle className="text-sm">{doc.name}</SheetTitle>
        <p className="text-xs text-muted-foreground">{file.filename} · v{file.version} · {fileSize(file.size)} · uploaded by {file.uploaded_by} {relative(file.uploaded_at)}</p>
      </SheetHeader>
      <div className="min-h-0 flex-1 bg-muted">
        {isPdf ? <iframe src={file.url} title={file.filename} className="h-full w-full" />
          : isImage ? <div className="grid h-full place-items-center overflow-auto p-4">
            {/* Authenticated, private file: next/image optimisation does not apply. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={file.url} alt={file.filename} className="max-h-full" /></div>
          : <div className="grid h-full place-items-center text-sm"><a href={`${file.url}?inline=false`} className="text-primary underline">Download to view</a></div>}
      </div>
      {canWork && doc.status === "received" && (
        <div className="space-y-2 border-t p-3">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (required to reject – the customer will see it)" className="h-8" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="destructive" disabled={!note.trim() || decide.isPending} onClick={() => decide.mutate(false)}><X /> Reject</Button>
            <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate(true)}><Check /> Verify</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ workflow & review */

export function WorkflowPanel({ r, canWork, isReviewer }: { r: R; canWork: boolean; isReviewer: boolean }) {
  const [comment, setComment] = useState("");
  const complete = useAction((id: string) => api.post(`${base(r)}/steps/${id}/complete`, { comment: comment || null, row_version: r.row_version }),
    { success: "Step completed", onDone: () => setComment("") });
  const reopen = useAction((id: string) => api.post(`${base(r)}/steps/${id}/reopen`), { success: "Step reopened" });
  const allDone = r.steps.every((s) => s.status === "done");
  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <section>
        {r.work_gate && (
          <div className="mb-3 flex items-center gap-2 rounded-md tone-action px-3 py-2 text-xs"><Lock className="size-3.5" />{r.work_gate} Steps after the first are locked.</div>
        )}
        <ol className="overflow-hidden rounded-lg border bg-card">
          {r.steps.map((s, i) => (
            <li key={s.id} className={cn("flex gap-3 border-b px-3 py-2.5 last:border-0", s.status === "in_progress" && "bg-accent/50")}>
              <span className="pt-0.5">
                {s.status === "done" ? <CheckCircle2 className="size-4 text-[var(--tone-success-fg)]" />
                  : s.status === "in_progress" ? <CircleDot className="size-4 text-primary" />
                  : <span className="grid size-4 place-items-center rounded-full border text-[9px] text-muted-foreground">{i + 1}</span>}
              </span>
              <div className="min-w-0 flex-1">
                <div className={cn("font-medium", s.status === "todo" && "text-muted-foreground")}>{s.name}</div>
                <div className="text-[11.5px] text-muted-foreground">
                  {s.status === "done" ? `Done by ${s.completed_by} · ${dateTime(s.completed_at)}` : s.status === "in_progress" ? `Started ${relative(s.started_at)} · target ${s.sla_days}d` : `Target ${s.sla_days}d`}
                </div>
                {s.comment && <div className="mt-1 text-xs">“{s.comment}”</div>}
                {s.status === "in_progress" && canWork && r.review_status !== "pending" && (
                  <div className="mt-2 flex gap-2">
                    <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Completion comment (optional)" className="h-7 text-xs"
                      onKeyDown={(e) => e.key === "Enter" && complete.mutate(s.id)} />
                    <Button size="sm" disabled={complete.isPending} onClick={() => complete.mutate(s.id)}><Check /> Complete</Button>
                  </div>
                )}
              </div>
              {s.status === "done" && canWork && r.review_status !== "pending" && (
                <Button size="icon-xs" variant="ghost" title="Reopen from this step" onClick={() => reopen.mutate(s.id)}><RotateCcw /></Button>
              )}
            </li>
          ))}
        </ol>
        {allDone && !r.config.requires_review && <p className="mt-2 text-xs text-muted-foreground">All steps complete. Go to Delivery to hand over to the customer.</p>}
      </section>
      {r.config.requires_review && <ReviewBox r={r} canWork={canWork} isReviewer={isReviewer} allDone={allDone} />}
    </div>
  );
}

function ReviewBox({ r, canWork, isReviewer, allDone }: { r: R; canWork: boolean; isReviewer: boolean; allDone: boolean }) {
  const [comment, setComment] = useState("");
  const submit = useAction(() => api.post(`${base(r)}/submit-review`, { comment: comment || null }), { success: "Sent to reviewer", onDone: () => setComment("") });
  const decide = useAction((approve: boolean) => api.post(`${base(r)}/review/${approve ? "approve" : "return"}`, { comment: comment || null }),
    { success: "Review recorded", onDone: () => setComment("") });
  return (
    <section className="rounded-lg border bg-card p-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Internal review</h3>
        <StatusChip value={r.review_status} />
      </div>
      {r.prepared_by && <p className="text-xs text-muted-foreground">Prepared by {r.prepared_by}{r.reviewer ? ` · reviewer ${r.reviewer}` : ""}</p>}
      {r.review_status === "pending" && isReviewer && (
        r.can_review ? (
          <div className="mt-3 space-y-2">
            <Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Review comments (required to return)" />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" disabled={!comment.trim() || decide.isPending} onClick={() => decide.mutate(false)}><RotateCcw /> Return for correction</Button>
              <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate(true)}><Check /> Approve</Button>
            </div>
          </div>
        ) : <p className="mt-3 rounded-md tone-muted p-2 text-xs">You prepared this work, so another reviewer must approve it.</p>
      )}
      {canWork && ["not_started", "returned"].includes(r.review_status) && (
        <div className="mt-3 space-y-2">
          <Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Note for the reviewer (optional)" />
          <Button size="sm" className="w-full" disabled={!allDone || submit.isPending} onClick={() => submit.mutate()}>
            <Send /> {r.review_status === "returned" ? "Resubmit for review" : "Submit for review"}
          </Button>
          {!allDone && <p className="text-[11px] text-muted-foreground">Complete all steps first.</p>}
        </div>
      )}
      {r.reviews.length > 0 && (
        <ol className="mt-3 space-y-2 border-t pt-3">
          {r.reviews.map((e) => (
            <li key={e.id} className="text-xs">
              <span className="font-medium capitalize">{e.action}</span> by {e.by} · <span className="text-muted-foreground">{dateTime(e.at)}</span>
              {e.comment && <div className="mt-0.5 rounded bg-muted px-2 py-1">{e.comment}</div>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ queries & notes */

export function QueriesPanel({ r, canWork }: { r: R; canWork: boolean }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(r.queries.length === 0);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [due, setDue] = useState("");
  const raise = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append("subject", subject); fd.append("body", body); if (due) fd.append("due_date", due);
      return api.form(`${base(r)}/queries`, fd);
    },
    onSuccess: () => { toast.success("Query sent to customer · SLA paused"); setSubject(""); setBody(""); setDue(""); setOpen(false); qc.invalidateQueries(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const close = useAction((id: string) => api.post(`${base(r)}/queries/${id}/close`), { success: "Query closed" });
  return (
    <div className="space-y-3">
      {canWork && (open ? (
        <div className="space-y-2 rounded-lg border bg-card p-3">
          <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">New query to customer</h3>
            <span className="text-[11px] text-muted-foreground">The customer sees this. Use Internal notes for team discussion.</span></div>
          <div className="grid gap-2 sm:grid-cols-[1fr_160px]">
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="h-8" />
            <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="h-8" aria-label="Reply by" />
          </div>
          <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="What do you need from the customer?" />
          <div className="flex justify-end gap-2">
            {r.queries.length > 0 && <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>}
            <Button size="sm" disabled={subject.trim().length < 3 || !body.trim() || raise.isPending} onClick={() => raise.mutate()}><Send /> Send query</Button>
          </div>
        </div>
      ) : <Button size="sm" variant="outline" onClick={() => setOpen(true)}><MessageSquarePlus /> Raise query</Button>)}
      {r.queries.map((q) => (
        <QueryThread key={q.id} q={q} side="staff" compact replyPath={`${base(r)}/queries/${q.id}/reply`}
          extra={canWork && q.status !== "closed" ? <Button size="xs" variant="ghost" onClick={() => close.mutate(q.id)}>Close</Button> : null} />
      ))}
    </div>
  );
}

export function NotesPanel({ r }: { r: R }) {
  const [body, setBody] = useState("");
  const add = useAction(() => api.post(`${base(r)}/notes`, { body }), { success: "Note added", onDone: () => setBody("") });
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-[var(--tone-violet-fg)]/30 bg-card p-3">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[var(--tone-violet-fg)]"><Lock className="size-3.5" /> Internal only – never visible to the customer</div>
        <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Observations, working notes, hand-over context…"
          onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && body.trim()) add.mutate(); }} />
        <div className="mt-2 flex justify-end"><Button size="sm" disabled={!body.trim() || add.isPending} onClick={() => add.mutate()}>Add note</Button></div>
      </div>
      {r.notes.map((n) => (
        <div key={n.id} className="rounded-lg tone-violet/40 border bg-card p-3">
          <div className="text-[11.5px] text-muted-foreground">{n.author} · {dateTime(n.at)}</div>
          <p className="mt-1 text-[13px] whitespace-pre-wrap">{n.body}</p>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ commercials */

export function CommercialsPanel({ r, canBill }: { r: R; canBill: boolean }) {
  const latest = r.estimates[0];
  const needsEstimate = r.config.requires_estimate && ["estimate_pending", "estimate_rejected"].includes(r.commercial_status);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Estimates</h3><StatusChip value={r.commercial_status} />
        </div>
        {canBill && (needsEstimate || latest?.status === "draft") && <EstimateForm r={r} />}
        {r.estimates.length === 0 && !needsEstimate && <p className="text-xs text-muted-foreground">{r.config.requires_estimate ? "—" : "Fixed fee service – no estimate needed."}</p>}
        {r.estimates.map((e) => (
          <div key={e.id} className="rounded-lg border bg-card p-3 text-[13px]">
            <div className="flex items-center justify-between"><span className="font-medium">Revision {e.revision}</span><StatusChip value={e.status === "sent" ? "estimate_sent" : e.status} /></div>
            <div className="mt-1 grid grid-cols-4 gap-2 tabular">
              <span><span className="block text-[11px] text-muted-foreground">Fees</span>{money(e.amount)}</span>
              <span><span className="block text-[11px] text-muted-foreground">Discount</span>{money(e.discount)}</span>
              <span><span className="block text-[11px] text-muted-foreground">GST</span>{money(e.tax_amount)}</span>
              <span><span className="block text-[11px] text-muted-foreground">Total</span><strong>{money(e.total)}</strong></span>
            </div>
            {e.scope_notes && <p className="mt-2 text-xs text-muted-foreground">{e.scope_notes}</p>}
            {e.rejection_reason && <p className="mt-2 rounded tone-danger px-2 py-1 text-xs">Customer: {e.rejection_reason}</p>}
          </div>
        ))}
      </section>
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Invoices</h3><StatusChip value={r.payment_status} />
        </div>
        <p className="text-xs text-muted-foreground">Billing: {label(r.config.payment_stage).replace("before delivery", "before delivery")} {r.config.base_fee ? `· fixed fee ${money(r.config.base_fee)}` : ""}{r.config.delivery_requires_payment && r.config.payment_stage !== "after_delivery" ? " · delivery needs payment" : ""}</p>
        {r.invoices.map((i) => (
          <div key={i.id} className="rounded-lg border bg-card p-3 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs">{i.number}</span>
              <span className="flex items-center gap-2">{i.overdue && <Chip tone="danger">Overdue</Chip>}<StatusChip value={i.status} /></span>
            </div>
            <div className="mt-1 text-muted-foreground">{i.description} · due {date(i.due_date)}</div>
            <div className="mt-1 flex justify-between tabular"><span>Total {money(i.total)}</span><span>Outstanding <strong>{money(i.outstanding)}</strong></span></div>
            {i.payments.map((p) => (
              <div key={p.id} className="mt-1 flex justify-between border-t pt-1 text-xs"><span>{money(p.amount)} · {modeLabel(p.mode)} · {date(p.paid_on)}</span><StatusChip value={p.status === "submitted" ? "received" : p.status} /></div>
            ))}
          </div>
        ))}
        {canBill && <InvoiceForm r={r} />}
      </section>
    </div>
  );
}

function EstimateForm({ r }: { r: R }) {
  const [amount, setAmount] = useState("");
  const [discount, setDiscount] = useState("0");
  const [notes, setNotes] = useState("");
  const create = useAction(() => api.post(`${base(r)}/estimates`, { amount, discount: discount || "0", tax_rate: r.config.tax_rate, scope_notes: notes || null, send: true }),
    { success: "Estimate sent to customer" });
  const total = (Number(amount) - Number(discount || 0)) * (1 + Number(r.config.tax_rate) / 100);
  return (
    <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
      <div className="grid grid-cols-2 gap-2">
        <div><Label className="text-[11px]">Professional fees (₹)</Label><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-8" /></div>
        <div><Label className="text-[11px]">Discount (₹)</Label><Input inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} className="h-8" /></div>
      </div>
      <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Scope and assumptions (shown to the customer)" />
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground tabular">Total incl. GST {r.config.tax_rate}%: <strong className="text-foreground">{amount ? money(total) : "—"}</strong></span>
        <Button size="sm" disabled={!(Number(amount) > 0) || create.isPending} onClick={() => create.mutate()}><Send /> Send estimate</Button>
      </div>
    </div>
  );
}

function InvoiceForm({ r }: { r: R }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState(`Professional fees – ${r.service}`);
  const create = useAction(() => api.post<{ number: string }>(`${base(r)}/invoices`, { base_amount: amount, tax_rate: r.config.tax_rate, description: desc }),
    { success: (x) => `Invoice ${x.number} issued`, onDone: () => { setOpen(false); setAmount(""); } });
  if (!open) return <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Raise additional invoice</Button>;
  return (
    <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
      <Input value={desc} onChange={(e) => setDesc(e.target.value)} className="h-8" />
      <div className="flex gap-2">
        <Input inputMode="decimal" placeholder="Amount before GST" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-8" />
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
        <Button size="sm" disabled={!(Number(amount) > 0) || create.isPending} onClick={() => create.mutate()}>Issue</Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ delivery */

export function DeliveryPanel({ r, canWork }: { r: R; canWork: boolean }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const f of files) { const fd = new FormData(); fd.append("title", title || f.name.replace(/\.[^.]+$/, "")); fd.append("file", f); await api.form(`${base(r)}/deliverables`, fd); }
    },
    onSuccess: () => { toast.success("Deliverable uploaded"); setTitle(""); qc.invalidateQueries(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const deliver = useAction(() => api.post(`${base(r)}/deliver`, { comment: comment || null, row_version: r.row_version }), { success: "Delivered to customer" });
  const delivered = ["delivered", "closed"].includes(r.status);
  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold">Deliverables</h3>
        {r.deliverables.map((d) => (
          <a key={d.id} href={d.file.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-[13px] hover:bg-muted/50">
            <FileText className="size-4 text-primary" /><span className="flex-1 font-medium">{d.title}</span>
            <span className="text-xs text-muted-foreground">{d.file.filename} · {relative(d.created_at)}</span>
          </a>
        ))}
        {!r.deliverables.length && <p className="text-xs text-muted-foreground">No deliverables yet. Customers only see them after delivery.</p>}
        {canWork && !delivered && (
          <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title, e.g. GST registration certificate" className="h-8" />
            <FileDrop compact multiple busy={upload.isPending} onFiles={(f) => upload.mutate(f)} label="Upload deliverable" />
          </div>
        )}
      </section>
      <section className="rounded-lg border bg-card p-3">
        <h3 className="text-sm font-semibold">{delivered ? "Delivered" : "Ready to deliver?"}</h3>
        {delivered ? <p className="mt-1 text-xs text-muted-foreground">This request has been delivered{r.status === "closed" ? " and closed" : "; it closes automatically once payment is settled"}.</p> : (
          <>
            <ul className="mt-2 space-y-1 text-xs">
              {r.delivery_blockers.length ? r.delivery_blockers.map((b) => <li key={b} className="flex gap-1.5 text-[var(--tone-action-fg)]"><X className="mt-0.5 size-3.5 shrink-0" />{b}</li>)
                : <li className="flex gap-1.5 text-[var(--tone-success-fg)]"><Check className="size-3.5" />All checks passed</li>}
            </ul>
            {canWork && (
              <div className="mt-3 space-y-2">
                <Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Message to the customer (optional)" />
                <Button className="w-full" disabled={r.delivery_blockers.length > 0 || deliver.isPending} onClick={() => deliver.mutate()}>
                  {deliver.isPending ? <Loader2 className="animate-spin" /> : <Send />} Deliver to customer
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ activity */

export function ActivityPanel({ r }: { r: R }) {
  return (
    <ol className="overflow-hidden rounded-lg border bg-card">
      {r.timeline.map((e) => (
        <li key={e.id} className="flex gap-3 border-b px-3 py-2 text-[13px] last:border-0">
          <span className="w-32 shrink-0 text-[11.5px] text-muted-foreground tabular">{dateTime(e.at)}</span>
          <span className="w-36 shrink-0 truncate font-medium">{e.actor}</span>
          <span className="flex-1">{e.summary}</span>
          <span className="hidden font-mono text-[11px] text-muted-foreground lg:inline">{e.action}</span>
        </li>
      ))}
    </ol>
  );
}
