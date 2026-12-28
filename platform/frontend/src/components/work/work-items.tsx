"use client";

import { ChevronDown, ChevronRight, MessageSquare, Trash2 } from "lucide-react";
import { useState } from "react";
import { Chip, FileLink, Tag } from "@/components/shared/bits";
import { FileDrop } from "@/components/shared/file-drop";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";
import { api, formData } from "@/lib/api";
import { shortDate } from "@/lib/format";
import type { StaffRequest, Tone, WorkItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export const ITEM_STATE: Record<WorkItem["state"], [string, Tone]> = {
  open: ["Open", "muted"], complete: ["Completed", "info"], review: ["In review", "violet"],
  changes: ["Changes requested", "danger"], approved: ["Approved", "success"],
};

export const DOC_TONE: Record<string, Tone> = {
  "Working paper": "muted", Draft: "action", "Final document": "success", Acknowledgement: "info", Other: "muted",
};

/** The service's workflow steps for this request: checklist, files, remarks, complete. */
export function WorkItems({ r, choose, selected, onSelect, onTicket }: {
  /** Several items can go for review: show a box on each to leave some out. */
  choose: boolean;
  r: StaffRequest; selected: Set<string>; onSelect: (id: string, on: boolean) => void; onTicket: (itemId: string) => void;
}) {
  const [open, setOpen] = useState<Set<string>>(() => {
    const first = r.work_items.find((i) => i.state === "open" || i.state === "changes") ?? r.work_items.find((i) => i.state === "complete");
    return new Set(first ? [first.id] : []);
  });
  const canWork = r.me.is_agent && r.status.code === "in_progress";
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <ul className="space-y-2.5">
      {r.work_items.map((item, idx) => (
        <Item key={item.id} r={r} item={item} n={idx + 1} open={open.has(item.id)} onToggle={() => toggle(item.id)} canWork={canWork} choose={choose}
          selected={selected.has(item.id)} onSelect={(on) => onSelect(item.id, on)} onTicket={() => onTicket(item.id)} />
      ))}
    </ul>
  );
}

function Item({ r, item, n, open, onToggle, canWork, choose, selected, onSelect, onTicket }: {
  r: StaffRequest; item: WorkItem; n: number; open: boolean; onToggle: () => void; canWork: boolean; choose: boolean;
  selected: boolean; onSelect: (on: boolean) => void; onTicket: () => void;
}) {
  const base = `/work/requests/${r.id}/work-items/${item.id}`;
  const editable = canWork && (item.state === "open" || item.state === "changes");
  const [remarks, setRemarks] = useState(item.remarks ?? "");
  const [docType, setDocType] = useState(r.doc_types[0]);
  const patch = useAction((body: { checklist?: boolean[]; remarks?: string }) => api.patch(base, body));
  const upload = useAction(async (files: File[]) => { for (const f of files) await api.form(`${base}/files`, formData({ file: f, doc_type: docType })); }, { success: "Uploaded" });
  const remove = useAction((linkId: string) => api.delete(`${base}/files/${linkId}`));
  const complete = useAction(async () => {
    if (remarks !== (item.remarks ?? "")) await api.patch(base, { remarks });
    return api.post(`${base}/complete`);
  }, { success: "Marked complete" });
  const reopen = useAction(() => api.post(`${base}/reopen`));
  const done = item.checklist.filter((c) => c.done).length;
  const openTickets = r.tickets.filter((t) => t.work_item_id === item.id && t.state !== "closed").length;
  const [label, tone] = item.state === "complete" && r.uses.review ? (["Completed · not sent for review", "action"] as const) : ITEM_STATE[item.state];

  return (
    <li className={cn("rounded-2xl border bg-glass-card", item.state === "changes" && "border-[var(--tone-danger-fg)]/30")}>
      <div className={cn("flex items-center gap-3 px-4 py-3", open && "border-b bg-muted/40")}>
        {choose && canWork && item.state === "complete" ? (
          <Checkbox checked={selected} onCheckedChange={(v) => onSelect(v === true)} aria-label={`Send ${item.name} for review`} />
        ) : <span className="w-4" />}
        <button onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={open}>
          {open ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
          <span className="text-sm font-semibold text-muted-foreground tabular">{n}</span>
          <span className="truncate font-medium">{item.name}</span>
        </button>
        <span className="hidden text-xs text-muted-foreground sm:inline">{item.checklist.length ? `${done}/${item.checklist.length} checks · ` : ""}{item.files.length} file{item.files.length === 1 ? "" : "s"}</span>
        {openTickets > 0 && <Chip tone="violet">{openTickets} ticket{openTickets > 1 ? "s" : ""}</Chip>}
        <Chip tone={tone}>{label}</Chip>
      </div>
      {open && (
        <div className="space-y-4 p-4">
          {item.checklist.length > 0 && (
            <ul className="space-y-1.5">
              {item.checklist.map((c, i) => (
                <li key={i}>
                  <label className="flex items-center gap-2.5 text-sm">
                    <Checkbox checked={c.done} disabled={!editable || patch.isPending}
                      onCheckedChange={(v) => patch.mutate({ checklist: item.checklist.map((x, j) => (j === i ? v === true : x.done)) })} />
                    <span className={cn(c.done && "text-muted-foreground line-through")}>{c.label}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <div>
            <div className="mb-1.5 text-xs font-semibold text-muted-foreground uppercase">Files</div>
            {item.files.length === 0 ? <p className="text-sm text-muted-foreground">No files yet.</p> : (
              <ul className="space-y-1.5">
                {item.files.map((f) => (
                  <li key={f.link_id} className="flex flex-wrap items-center gap-2">
                    <Tag tone={DOC_TONE[f.doc_type] ?? "muted"}>{f.doc_type}</Tag>
                    <FileLink file={f} className="min-w-0 flex-1" />
                    {f.delivered && <Chip tone="success">Delivered</Chip>}
                    <span className="text-xs text-muted-foreground">{f.uploaded_by} · {shortDate(f.uploaded_at)}</span>
                    {editable && <button aria-label={`Remove ${f.filename}`} className="rounded p-1 hover:bg-muted" onClick={() => remove.mutate(f.link_id)}><Trash2 className="size-3.5" /></button>}
                  </li>
                ))}
              </ul>
            )}
            {editable && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <NativeSelect wrapperClassName="w-44" value={docType} onChange={(e) => setDocType(e.target.value)} aria-label="Document type">
                  {r.doc_types.map((t) => <option key={t}>{t}</option>)}
                </NativeSelect>
                <FileDrop compact multiple className="w-auto" busy={upload.isPending} label="Upload" onFiles={(f) => upload.mutate(f)} />
              </div>
            )}
          </div>
          <div>
            <div className="mb-1.5 text-xs font-semibold text-muted-foreground uppercase">Remarks</div>
            {editable ? (
              <Textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={4000}
                onBlur={() => remarks !== (item.remarks ?? "") && patch.mutate({ remarks })} placeholder="What was done, what to note" />
            ) : <p className="text-sm whitespace-pre-line">{item.remarks || <span className="text-muted-foreground">No remarks.</span>}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {item.completed_at && <span className="text-xs text-muted-foreground">Completed {shortDate(item.completed_at)} by {item.completed_by}</span>}
            <div className="ml-auto flex gap-2">
              {(r.me.is_agent || r.me.reviewer) && r.status.code !== "completed" && <Button size="sm" variant="ghost" onClick={onTicket}><MessageSquare /> Ticket</Button>}
              {canWork && item.state === "complete" && <Button size="sm" variant="outline" onClick={() => reopen.mutate()}>Reopen</Button>}
              {editable && (
                <Button size="sm" disabled={done < item.checklist.length || complete.isPending}
                  title={done < item.checklist.length ? `Tick all ${item.checklist.length} checklist items first` : undefined}
                  onClick={() => complete.mutate()}>Mark complete</Button>
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  );
}
