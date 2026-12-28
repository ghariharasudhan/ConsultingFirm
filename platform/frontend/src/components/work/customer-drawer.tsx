"use client";

import { useState } from "react";
import { Field, FormSection } from "@/components/shared/kit";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { FormDrawer } from "@/components/work/form-drawer";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { BUSINESS_TYPES, SOURCES } from "@/lib/format";
import type { StaffCustomer } from "@/lib/types";

/** How the information reached us. Nothing is preselected, so the record is a deliberate answer. */
export function SourceSelect(props: React.ComponentProps<typeof NativeSelect>) {
  return <NativeSelect {...props}><option value="">Choose…</option>{SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NativeSelect>;
}

export function CustomerDrawer({ c, onClose }: { c: StaffCustomer; onClose: () => void }) {
  const [f, setF] = useState({ name: c.name, contact_name: c.contact_name ?? "", kind: c.kind, business_type: c.business_type ?? "", pan: c.pan ?? "", gstin: c.gstin ?? "",
    email: c.email, phone: c.phone ?? "", city: c.city ?? "", state: c.state ?? "", source: "", note: "" });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const save = useAction(() => api.put(`/work/customers/${c.id}`, f), { success: "Customer updated", onDone: onClose });
  const types = f.business_type && !BUSINESS_TYPES.includes(f.business_type) ? [f.business_type, ...BUSINESS_TYPES] : BUSINESS_TYPES;
  return (
    <FormDrawer open onOpenChange={(o) => !o && onClose()} title={`Update ${c.name}`} description="Every change is kept with your name and how you got the information." busy={save.isPending} onSubmit={() => save.mutate()}>
      <FormSection n={1} title="Where this came from">
        <Field label="Received by" required><SourceSelect value={f.source} onChange={(e) => set({ source: e.target.value })} required /></Field>
        <Field label="Note" hint="Who you spoke to, or what they sent"><Input value={f.note} maxLength={4000} onChange={(e) => set({ note: e.target.value })} /></Field>
      </FormSection>
      <FormSection n={2} title="Contact">
        <Field label={f.kind === "individual" ? "Full name" : f.kind === "trust" ? "Trust name" : "Business name"} required><Input value={f.name} minLength={2} maxLength={200} onChange={(e) => set({ name: e.target.value })} required /></Field>
        {f.kind !== "individual" && <Field label="Contact person" required><Input value={f.contact_name} minLength={2} maxLength={200} onChange={(e) => set({ contact_name: e.target.value })} required /></Field>}
        <Field label="Mobile"><Input type="tel" value={f.phone} maxLength={30} onChange={(e) => set({ phone: e.target.value })} /></Field>
        <Field label="Contact email" required hint={c.login ? `Sign-in and automatic emails stay on ${c.login.email}` : undefined}><Input type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} required /></Field>
        <Field label="City"><Input value={f.city} maxLength={100} onChange={(e) => set({ city: e.target.value })} /></Field>
        <Field label="State"><Input value={f.state} maxLength={60} onChange={(e) => set({ state: e.target.value })} /></Field>
      </FormSection>
      <FormSection n={3} title="Business and tax">
        <Field label="Customer type"><NativeSelect value={f.kind} onChange={(e) => set({ kind: e.target.value })}>
          <option value="business">Business</option><option value="individual">Individual</option><option value="trust">Trust or society</option></NativeSelect></Field>
        {f.kind === "business" && <Field label="Business type"><NativeSelect value={f.business_type} onChange={(e) => set({ business_type: e.target.value })}>
          <option value="">Choose…</option>{types.map((b) => <option key={b}>{b}</option>)}</NativeSelect></Field>}
        <Field label="PAN"><Input className="uppercase" maxLength={10} value={f.pan} onChange={(e) => set({ pan: e.target.value.toUpperCase() })} /></Field>
        <Field label="GSTIN"><Input className="uppercase" maxLength={15} value={f.gstin} onChange={(e) => set({ gstin: e.target.value.toUpperCase() })} /></Field>
      </FormSection>
    </FormDrawer>
  );
}

export function NoteDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const [source, setSource] = useState("");
  const [note, setNote] = useState("");
  const save = useAction(() => api.post(`/work/customers/${id}/notes`, { source, note }), { success: "Note added", onDone: onClose });
  return (
    <FormDrawer open onOpenChange={(o) => !o && onClose()} title="Add note" description="Only staff see notes." busy={save.isPending} onSubmit={() => save.mutate()}>
      <FormSection n={1} title="Note">
        <Field label="Received by" required><SourceSelect value={source} onChange={(e) => setSource(e.target.value)} required /></Field>
        <Field label="What they said" required className="sm:col-span-2"><Textarea rows={5} value={note} minLength={2} maxLength={4000} onChange={(e) => setNote(e.target.value)} required /></Field>
      </FormSection>
    </FormDrawer>
  );
}
