"use client";

import { ArrowLeft, Plus } from "lucide-react";
import { useState } from "react";
import { Chip, Tag } from "@/components/shared/bits";
import { ACCEPT } from "@/components/shared/file-drop";
import { Card, CheckField, Field, FormSection, Pills } from "@/components/shared/kit";
import { TicketThread } from "@/components/shared/ticket-thread";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { DRAWER_BODY } from "@/components/work/form-drawer";
import { useAction } from "@/hooks/use-action";
import { useMe } from "@/hooks/use-me";
import { api, formData } from "@/lib/api";
import { shortDate } from "@/lib/format";
import type { StaffRequest, StaffTicket, Tone } from "@/lib/types";

export type DrawerState = null | { view: "list" } | { view: "thread"; id: string } |
  { view: "new"; kind?: "external" | "internal"; subject?: string; documentId?: string; workItemId?: string };

const STATE: Record<StaffTicket["state"], [string, Tone]> = {
  pending_customer: ["Pending with Customer", "danger"], pending_agent: ["Pending with Agent", "info"],
  pending_reviewer: ["Pending with Reviewer", "violet"], closed: ["Closed", "success"],
};

export function TicketsDrawer({ r, state, onState }: { r: StaffRequest; state: DrawerState; onState: (s: DrawerState) => void }) {
  const { data: me } = useMe();
  const [filter, setFilter] = useState<"all" | "external" | "internal">("all");
  const base = `/work/requests/${r.id}/tickets`;
  const reply = useAction(({ id, body, file }: { id: string; body: string; file: File | null }) =>
    api.form(`${base}/${id}/reply`, formData({ body, file })), { success: "Sent" });
  const close = useAction((id: string) => api.post(`${base}/${id}/close`), { success: "Ticket closed" });
  const wait = useAction(({ id, on }: { id: string; on: boolean }) => api.post(`${base}/${id}/wait`, { on }));
  const thread = state?.view === "thread" ? r.tickets.find((t) => t.id === state.id) : undefined;
  const canAct = r.me.is_agent || r.me.reviewer;
  const shown = r.tickets.filter((t) => filter === "all" || t.kind === filter).slice().reverse();

  return (
    <Sheet open={!!state} onOpenChange={(o) => !o && onState(null)}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{thread ? `${thread.number} · ${thread.subject}` : state?.view === "new" ? "New ticket" : "Tickets"}</SheetTitle>
          <SheetDescription>{r.number} · {r.customer.name}</SheetDescription>
        </SheetHeader>
        {state?.view === "new" ? <NewTicket r={r} init={state} onDone={(id) => onState(id ? { view: "thread", id } : { view: "list" })} /> : (
        <div className={DRAWER_BODY}>
          {state?.view === "list" && (
            <>
              <div className="flex items-center gap-2">
                <Pills value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "external", label: "External" }, { value: "internal", label: "Internal" }]} />
                {canAct && r.status.code !== "completed" && r.status.code !== "cancelled" && (
                  <Button size="sm" className="ml-auto" onClick={() => onState({ view: "new" })}><Plus /> New</Button>
                )}
              </div>
              {shown.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No tickets yet.</p> : (
                <ul className="space-y-2">
                  {shown.map((t) => (
                    <li key={t.id}>
                      <button className="w-full rounded-2xl border border-glass-line bg-glass-card p-4 text-left shadow-card hover:border-primary/40" onClick={() => onState({ view: "thread", id: t.id })}>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-muted-foreground">{t.number}</span>
                          <Tag tone={t.kind === "external" ? "neutral" : "violet"}>{t.kind === "external" ? "External" : "Internal"}</Tag>
                          <span className="ml-auto text-xs text-muted-foreground">{shortDate(t.updated_at)}</span>
                        </div>
                        <div className="mt-1 font-medium">{t.subject}</div>
                        {t.link && <div className="text-xs text-muted-foreground">{t.link}</div>}
                        <Chip tone={STATE[t.state][1]} className="mt-2">{STATE[t.state][0]}</Chip>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {thread && (
            <>
              <button className="flex items-center gap-1 self-start text-sm text-muted-foreground hover:text-foreground" onClick={() => onState({ view: "list" })}><ArrowLeft className="size-4" /> All tickets</button>
              <Card bodyClassName="space-y-4 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Tag tone={thread.kind === "external" ? "neutral" : "violet"}>{thread.kind === "external" ? "External · customer" : "Internal"}</Tag>
                <Chip tone={STATE[thread.state][1]}>{STATE[thread.state][0]}</Chip>
                {thread.link && <span className="text-xs text-muted-foreground">{thread.link}</span>}
                {canAct && thread.state !== "closed" && <Button size="xs" variant="outline" className="ml-auto" onClick={() => close.mutate(thread.id)}>Close ticket</Button>}
              </div>
              {r.me.is_agent && thread.kind === "external" && thread.state !== "closed" && ["in_progress", "client_inputs"].includes(r.status.code) && (
                <label className="flex items-start gap-2 rounded-xl border p-3 text-sm">
                  <input type="checkbox" className="mt-0.5" checked={thread.waiting_for_customer} disabled={wait.isPending}
                    onChange={(e) => wait.mutate({ id: thread.id, on: e.target.checked })} />
                  <span><b>Waiting for customer</b><span className="block text-xs text-muted-foreground">Moves the request to Client Inputs and pauses the SLA until they reply.</span></span>
                </label>
              )}
              <TicketThread messages={thread.messages} mine={(m) => m.author_id === me?.id} busy={reply.isPending}
                canReply={thread.state !== "closed" && canAct}
                hint={thread.kind === "external" ? "Sending sets the ticket to Pending with Customer." : r.me.reviewer ? "Sending sets the ticket to Pending with Agent." : "Sending sets the ticket to Pending with Reviewer."}
                onSend={(body, file) => reply.mutateAsync({ id: thread.id, body, file })} />
              </Card>
            </>
          )}
        </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function NewTicket({ r, init, onDone }: { r: StaffRequest; init: Extract<DrawerState, { view: "new" }>; onDone: (id?: string) => void }) {
  const [kind, setKind] = useState<"external" | "internal">(init.kind ?? (r.me.reviewer ? "internal" : "external"));
  const [subject, setSubject] = useState(init.subject ?? "");
  const [link, setLink] = useState(init.documentId ? `d:${init.documentId}` : init.workItemId ? `w:${init.workItemId}` : "");
  const [body, setBody] = useState("");
  const [waitOn, setWaitOn] = useState(r.status.code === "in_progress");
  const [file, setFile] = useState<File | null>(null);
  const create = useAction(() => api.form<{ id: string }>(`/work/requests/${r.id}/tickets`, formData({
    kind, subject, body, file, document_id: link.startsWith("d:") ? link.slice(2) : null,
    work_item_id: link.startsWith("w:") ? link.slice(2) : null, wait: kind === "external" && r.me.is_agent && waitOn && r.status.code === "in_progress",
  })), { success: "Ticket raised", onDone: (t) => onDone(t.id) });
  return (
    <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
      <div className={DRAWER_BODY}>
      <FormSection n={1} title="Who it is for" columns={1}>
      <Pills value={kind} onChange={setKind} options={[{ value: "external", label: "External · customer" }, { value: "internal", label: "Internal · team or review" }]} />
      </FormSection>
      <FormSection n={2} title="Ticket">
      <Field label="Subject" required><Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} required /></Field>
      <Field label="About">
        <NativeSelect value={link} onChange={(e) => setLink(e.target.value)}>
          <option value="">The request in general</option>
          <optgroup label="Documents">{r.documents.map((d) => <option key={d.id} value={`d:${d.id}`}>{d.name}</option>)}</optgroup>
          <optgroup label="Work items">{r.work_items.map((w) => <option key={w.id} value={`w:${w.id}`}>{w.name}</option>)}</optgroup>
        </NativeSelect>
      </Field>
      <Field label="Message" required className="sm:col-span-2"><Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} required /></Field>
      <Field label="Attachment"><input type="file" accept={ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" /></Field>
      {kind === "external" && r.me.is_agent && r.status.code === "in_progress" && (
        <CheckField label="Waiting for customer" hint="Moves the request to Client Inputs; the SLA pauses." checked={waitOn} onChange={(e) => setWaitOn(e.target.checked)} />
      )}
      {kind === "external" && r.status.code === "submitted" && (
        <p className="text-sm text-muted-foreground sm:col-span-2">The request waits for the customer and the SLA pauses until they reply or send the document. It stays at {r.status.name}.</p>
      )}
      </FormSection>
      </div>
      <SheetFooter>
        <Button type="button" variant="outline" onClick={() => onDone()}>Cancel</Button>
        <Button type="submit" disabled={create.isPending || !subject.trim() || !body.trim()}>Send</Button>
      </SheetFooter>
    </form>
  );
}
