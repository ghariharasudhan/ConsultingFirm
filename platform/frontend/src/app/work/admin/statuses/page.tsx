"use client";

import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Chip, PENDING_TONE, Tag } from "@/components/shared/bits";
import { ActionsHead, CheckField, Field, FormSection, PageShell, RowAction, RowActions } from "@/components/shared/kit";
import { ExportButton, ListTable } from "@/components/shared/list-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { FormDrawer } from "@/components/work/form-drawer";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import type { ExportColumn } from "@/lib/export";
import { PENDING_LABEL } from "@/lib/format";
import type { StatusRow } from "@/lib/types";

// Who a system status waits for (fixed by the workflow).
const SYSTEM_PENDING: Record<string, string[]> = {
  submitted: ["agent"], estimate: ["finance", "customer"], advance: ["finance", "customer", "finance"],
  in_progress: ["agent"], review: ["reviewer"], pre_delivery: ["finance", "customer", "finance"],
  final_payment: ["finance", "customer", "finance"], completed: [], cancelled: [],
};
const QUEUE: Record<string, string> = { service_team: "Service team", finance: "Finance", review: "Reviewers" };
const CLOCK: Record<string, string> = {
  estimate: "Running with Finance · paused with Customer", advance: "Running with Finance · paused with Customer",
  pre_delivery: "Running with Finance · paused with Customer", final_payment: "Stopped (delivered)", completed: "Stopped", cancelled: "Stopped",
};

const pendingOf = (s: StatusRow): string[] => (s.kind === "agent" ? [s.pending_with ?? "agent"] : SYSTEM_PENDING[s.code] ?? []);
const clockOf = (s: StatusRow): string => (s.kind === "agent" ? (s.pauses_sla ? "Paused" : "Running") : CLOCK[s.code] ?? (s.code === "submitted" ? "Starts" : "Running"));

const EXPORT: { title: string; columns: ExportColumn<StatusRow>[] } = { title: "Status master", columns: [
  { header: "Status", value: (s) => s.name }, { header: "Type", value: (s) => (s.kind === "agent" ? "Agent" : "System") },
  { header: "Pending with", value: (s) => pendingOf(s).map((p) => PENDING_LABEL[p] ?? p).join(" → ") }, { header: "Queue", value: (s) => s.queue && QUEUE[s.queue] },
  { header: "SLA clock", value: clockOf }, { header: "Customer sees", value: (s) => s.customer_label },
  { header: "Open requests", value: (s) => s.open_requests }, { header: "Active", value: (s) => (s.is_active ? "On" : "Off") },
] };

type Form = { code?: string; name: string; customer_label: string; pending_with: string; pauses_sla: boolean; is_active: boolean; kind: "system" | "agent"; required?: boolean };

export default function StatusMaster() {
  const { data = [] } = useQuery({ queryKey: ["admin", "statuses"], queryFn: () => api.get<StatusRow[]>("/admin/statuses") });
  const [form, setForm] = useState<Form | null>(null);
  const save = useAction(() => {
    const body = { name: form!.name, customer_label: form!.customer_label, pending_with: form!.kind === "agent" ? form!.pending_with : null,
      pauses_sla: form!.pauses_sla, is_active: form!.is_active };
    return form!.code ? api.put(`/admin/statuses/${form!.code}`, body) : api.post("/admin/statuses", body);
  }, { success: "Saved", onDone: () => setForm(null) });
  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));

  return (
    <PageShell crumbs={[{ label: "Administration" }, { label: "Status master" }]} title="Status master" subtitle="One status list for every service. System statuses drive the workflow; agent statuses are picked by the agent during work."
      actions={<><ExportButton {...EXPORT} rows={data} /><Button onClick={() => setForm({ name: "", customer_label: "", pending_with: "customer", pauses_sla: true, is_active: true, kind: "agent" })}><Plus /> Add agent status</Button></>}>
      <ListTable rows={data} rowHeight={66} exportAs={EXPORT}
        head={<><th>#</th><th>Status</th><th>Type</th><th>Pending with</th><th>Queue</th><th>SLA clock</th><th>Customer sees</th><th>Open</th><th>Active</th><ActionsHead /></>}>
        {(s, i) => {
            const pend = pendingOf(s);
            const clock = clockOf(s);
            return (
              <tr key={s.code} className={s.is_active ? undefined : "opacity-60"}>
                <td className="tabular">{i + 1}</td>
                <td>{s.name}</td>
                <td><Tag tone={s.kind === "agent" ? "info" : "neutral"}>{s.kind === "agent" ? "Agent" : "System"}</Tag></td>
                <td><div className="flex flex-wrap items-center gap-1">{pend.length ? pend.map((p, j) => (
                  <span key={j} className="flex items-center gap-1">{j > 0 && <span className="text-muted-foreground">→</span>}<Chip tone={PENDING_TONE[p]}>{PENDING_LABEL[p] ?? p}</Chip></span>
                )) : "—"}</div></td>
                <td>{s.queue ? QUEUE[s.queue] : "—"}</td>
                <td className="text-muted-foreground">{clock}</td>
                <td>{s.customer_label}</td>
                <td className="tabular">{s.open_requests || "—"}</td>
                <td>{s.is_active ? "On" : "Off"}</td>
                <RowActions><RowAction icon={Pencil} label={`Edit ${s.name}`} onClick={() => setForm({ code: s.code, name: s.name, customer_label: s.customer_label,
                  pending_with: s.pending_with ?? "agent", pauses_sla: s.pauses_sla, is_active: s.is_active, kind: s.kind, required: s.required })} /></RowActions>
              </tr>
            );
        }}
      </ListTable>
      <p className="mt-3 text-xs text-muted-foreground">Which of Estimate Approval, Advance Payment, Review, Pre-Delivery Payment and Final Payment a request goes through is set on each service.</p>

      {form && (
        <FormDrawer open onOpenChange={(o) => !o && setForm(null)} title={form.code ? `Edit ${form.name}` : "Add agent status"} busy={save.isPending} onSubmit={() => save.mutate()}
          description={form.kind === "system" ? "System statuses keep their place in the workflow. You can rename them and change what customers see." : "The agent can pick this status while work is in progress."}>
          <FormSection n={1} title="Names">
            <Field label="Name" required><Input value={form.name} onChange={(e) => set({ name: e.target.value })} required maxLength={80} /></Field>
            <Field label="Customer sees" required><Input value={form.customer_label} onChange={(e) => set({ customer_label: e.target.value })} required maxLength={120} /></Field>
          </FormSection>
          {form.kind === "agent" && (
            <FormSection n={2} title="Behaviour">
              <Field label="Pending with" className="sm:col-span-2">
                <NativeSelect value={form.pending_with} onChange={(e) => set({ pending_with: e.target.value })}>
                  <option value="customer">Customer</option><option value="third_party">Third party</option><option value="agent">Agent</option>
                </NativeSelect>
              </Field>
              <CheckField label="SLA clock pauses in this status" checked={form.pauses_sla} onChange={(e) => set({ pauses_sla: e.target.checked })} />
              <CheckField label="Active" hint={form.required && "Always on: used when a ticket waits for the customer"} checked={form.is_active} disabled={form.required} onChange={(e) => set({ is_active: e.target.checked })} />
            </FormSection>
          )}
        </FormDrawer>
      )}
    </PageShell>
  );
}
