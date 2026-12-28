"use client";

import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Chip } from "@/components/shared/bits";
import { ActionsHead, CheckField, Field, FilterBar, FormSection, PageShell, RowAction, RowActions, SearchFilter } from "@/components/shared/kit";
import { ExportButton, ListTable } from "@/components/shared/list-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormDrawer } from "@/components/work/form-drawer";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import type { ExportColumn } from "@/lib/export";
import type { DocumentTypeRow } from "@/lib/types";

type Form = { id?: string; code?: string; name: string; description: string; is_active: boolean };

const EXPORT: { title: string; columns: ExportColumn<DocumentTypeRow>[] } = { title: "Document types", columns: [
  { header: "Document type", value: (t) => t.name }, { header: "Code", value: (t) => t.code }, { header: "Description", value: (t) => t.description },
  { header: "Used in service documents", value: (t) => t.used }, { header: "Status", value: (t) => (t.is_active ? "Active" : "Inactive") },
] };

export default function DocumentTypes() {
  const { data = [] } = useQuery({ queryKey: ["admin", "document-types"], queryFn: () => api.get<DocumentTypeRow[]>("/admin/document-types") });
  const [q, setQ] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const save = useAction(() => {
    const body = { name: form!.name, description: form!.description || null, is_active: form!.is_active };
    return form!.id ? api.put(`/admin/document-types/${form!.id}`, body) : api.post("/admin/document-types", body);
  }, { success: "Saved", onDone: () => setForm(null) });
  const shown = data.filter((t) => `${t.name} ${t.code}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <PageShell crumbs={[{ label: "Administration" }, { label: "Document types" }]} title="Document types" subtitle="The master list customers choose from when they upload a document. Each service says which types it accepts."
      actions={<><ExportButton {...EXPORT} rows={shown} /><Button onClick={() => setForm({ name: "", description: "", is_active: true })}><Plus /> Add document type</Button></>}>
      <FilterBar active={!!q} onReset={() => setQ("")}><SearchFilter value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search document types…" aria-label="Search document types" /></FilterBar>
      <ListTable rows={shown} exportAs={EXPORT} pageKey={q} empty="No document types match."
        head={<><th>Document type</th><th>Code</th><th>Used in</th><th>Status</th><ActionsHead /></>}>
        {(t) => (
            <tr key={t.id} className={t.is_active ? undefined : "opacity-60"}>
              <td>{t.name}{t.description && <div className="text-xs text-muted-foreground">{t.description}</div>}</td>
              <td className="text-xs text-muted-foreground">{t.code}</td>
              <td className="tabular">{t.used} service document{t.used === 1 ? "" : "s"}</td>
              <td>{t.is_active ? <Chip tone="success">Active</Chip> : <Chip tone="muted">Inactive</Chip>}</td>
              <RowActions><RowAction icon={Pencil} label={`Edit ${t.name}`}
                onClick={() => setForm({ id: t.id, code: t.code, name: t.name, description: t.description ?? "", is_active: t.is_active })} /></RowActions>
            </tr>
        )}
      </ListTable>
      {form && (
        <FormDrawer open onOpenChange={(o) => !o && setForm(null)} title={form.id ? "Edit document type" : "Add document type"} busy={save.isPending} onSubmit={() => save.mutate()}>
          <FormSection n={1} title="Document type">
          <Field label="Name" required className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={120} placeholder="e.g. PAN card" /></Field>
          <Field label="Description" hint="What a valid one looks like" className="sm:col-span-2"><Textarea rows={3} maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <CheckField label="Active" hint="Can be added to a service" checked={form.is_active} disabled={form.code === "OTHER"} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
          </FormSection>
        </FormDrawer>
      )}
    </PageShell>
  );
}
