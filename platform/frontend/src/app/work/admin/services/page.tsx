"use client";

import { useQuery } from "@tanstack/react-query";
import { Boxes, Pencil } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Chip, Empty, Tag } from "@/components/shared/bits";
import { ActionsHead, Field, FilterBar, FormSection, PageShell, RowAction, RowActions, SearchFilter, SectionTitle, SelectFilter } from "@/components/shared/kit";
import { ExportButton, ListTable } from "@/components/shared/list-table";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { FormDrawer } from "@/components/work/form-drawer";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import type { ExportColumn } from "@/lib/export";
import { timelineDays } from "@/lib/format";
import type { AdminCategory, AdminServiceRow, Team } from "@/lib/types";

const USES: [keyof AdminServiceRow["uses"], string][] = [["estimate", "Estimate"], ["advance", "Advance"], ["review", "Review"], ["pre_delivery", "Pre-delivery"], ["final", "Final payment"]];

const EXPORT: { title: string; columns: ExportColumn<AdminServiceRow>[] } = { title: "Services", columns: [
  { header: "Service", value: (s) => s.name }, { header: "Category", value: (s) => s.category }, { header: "Team", value: (s) => s.team },
  { header: "Statuses used", value: (s) => USES.filter(([k]) => s.uses[k]).map(([, l]) => l).join(", ") },
  { header: "Timeline", value: (s) => timelineDays(s.timeline) ?? s.timeline.condition }, { header: "SLA (days)", value: (s) => s.turnaround_days },
  { header: "Our fee", value: (s) => (s.priced ? "Set" : "Not set") }, { header: "Published", value: (s) => (s.deployed ? "Yes" : "No") },
] };
const teamCounts = (c: AdminCategory) => c.teams.map((t) => `${t.name}: ${t.services}`).join(", ");
const CATEGORY_EXPORT: { title: string; columns: ExportColumn<AdminCategory>[] } = { title: "Service categories", columns: [
  { header: "Category", value: (c) => c.name }, { header: "Order", value: (c) => c.sort }, { header: "Services", value: (c) => c.services },
  { header: "Services by team", value: teamCounts },
] };

export default function AdminServices() {
  const { data = [], isLoading } = useQuery({ queryKey: ["admin", "services"], queryFn: () => api.get<AdminServiceRow[]>("/admin/services") });
  const { data: cats = [] } = useQuery({ queryKey: ["admin", "categories"], queryFn: () => api.get<AdminCategory[]>("/admin/categories") });
  const [q, setQ] = useState("");
  const [inCat, setInCat] = useState("");
  const [show, setShow] = useState<"" | "yes" | "no" | "no_fee" | "no_days">("");
  const deploy = useAction(({ id, deployed }: { id: string; deployed: boolean }) => api.put(`/admin/services/${id}/deployed`, { deployed }), { success: "Saved" });
  const needle = q.trim().toLowerCase();
  const shown = data.filter((s) => (!inCat || s.category === inCat) && (!needle || `${s.name} ${s.slug}`.toLowerCase().includes(needle)) &&
    (!show || (show === "yes" ? s.deployed : show === "no" ? !s.deployed : show === "no_fee" ? !s.priced : timelineDays(s.timeline) === null)));
  const { data: teams = [] } = useQuery({ queryKey: ["admin", "teams"], queryFn: () => api.get<Team[]>("/admin/teams") });
  const [cat, setCat] = useState<{ id: string; name: string; sort: number; team_id: string } | null>(null);
  const editing = cats.find((c) => c.id === cat?.id);
  const saveCat = useAction(() => api.put<{ moved: number }>(`/admin/categories/${cat!.id}`, { ...cat, team_id: cat!.team_id || null }),
    { success: (r) => (r.moved ? `Saved. ${r.moved} service${r.moved === 1 ? "" : "s"} moved.` : "Saved"), onDone: () => setCat(null) });
  return (
    <PageShell crumbs={[{ label: "Administration" }, { label: "Services" }]} title="Services" subtitle="The catalog customers request from. Each service belongs to a team and says which statuses it goes through. Customers see only published services."
      actions={<ExportButton {...EXPORT} rows={shown} />}>
      {!isLoading && data.length === 0 ? (
        <Empty icon={Boxes} title="No services yet">The service catalog has not been loaded.</Empty>
      ) : (
        <>
        <FilterBar active={!!q || !!inCat || !!show} onReset={() => { setQ(""); setInCat(""); setShow(""); }}
          aside={`${data.filter((s) => s.deployed).length} published`}>
          <SearchFilter value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search services…" aria-label="Search services" />
          <SelectFilter wrapperClassName="w-60" aria-label="Category" value={inCat} onChange={(e) => setInCat(e.target.value)}>
            <option value="">Category [All]</option>{cats.map((c) => <option key={c.id}>{c.name}</option>)}
          </SelectFilter>
          <SelectFilter wrapperClassName="w-52" aria-label="Show" value={show} onChange={(e) => setShow(e.target.value as typeof show)}>
            <option value="">Published [All]</option><option value="yes">Published</option><option value="no">Not published</option>
            <option value="no_fee">Our fee not set</option><option value="no_days">No timeline in days</option>
          </SelectFilter>
        </FilterBar>
        <ListTable rows={shown} rowHeight={66} exportAs={EXPORT} pageKey={`${q}|${inCat}|${show}`} empty="No services match."
          head={<><th>Service</th><th>Category</th><th>Team</th><th>Statuses used</th><th>Timeline</th><th>SLA</th><th>Our fee</th><th>Published</th></>}>
          {(s) => (
              <tr key={s.id}>
                <td><Link href={`/work/admin/services/${s.id}`} className="font-medium text-link hover:underline">{s.name}</Link><div className="text-xs text-muted-foreground">/{s.slug}</div></td>
                <td>{s.category}</td><td>{s.team}</td>
                <td><div className="flex flex-wrap gap-1">{USES.filter(([k]) => s.uses[k]).map(([k, l]) => <Tag key={k} tone="info">{l}</Tag>)}</div></td>
                <td className="tabular">{timelineDays(s.timeline) ?? <span className="text-muted-foreground" title={s.timeline.condition ?? undefined}>Not in days</span>}</td>
                <td className="tabular">{s.turnaround_days} days</td>
                <td>{s.priced ? "Set" : <span className="text-muted-foreground">Not set</span>}</td>
                <td><label className="flex items-center gap-2"><input type="checkbox" aria-label={`Publish ${s.name}`} checked={s.deployed} disabled={deploy.isPending}
                  onChange={(e) => deploy.mutate({ id: s.id, deployed: e.target.checked })} />{s.deployed ? <Chip tone="success">Yes</Chip> : <Chip tone="muted">No</Chip>}</label></td>
              </tr>
          )}
        </ListTable>
        </>
      )}

      <SectionTitle>Categories</SectionTitle>
      <ListTable rows={cats} exportAs={CATEGORY_EXPORT} empty="No categories yet." rowHeight={52} className="max-w-4xl"
        head={<><th>Category</th><th>Order</th><th>Services</th><th>Services by team</th><ActionsHead /></>}>
        {(c) => (
            <tr key={c.id}><td>{c.name}</td><td className="tabular">{c.sort}</td><td className="tabular">{c.services}</td>
              <td><div className="flex flex-wrap gap-1">{c.teams.length ? c.teams.map((t) => <Tag key={t.team_id} tone="info">{t.name}: {t.services}</Tag>) : "—"}</div></td>
              <RowActions><RowAction icon={Pencil} label={`Edit ${c.name}`} onClick={() => setCat({ id: c.id, name: c.name, sort: c.sort, team_id: "" })} /></RowActions></tr>
        )}
      </ListTable>
      {cat && (
        <FormDrawer open onOpenChange={(o) => !o && setCat(null)} title="Edit category" busy={saveCat.isPending} onSubmit={() => saveCat.mutate()}>
          <FormSection n={1} title="Category">
          <Field label="Name" required><Input value={cat.name} onChange={(e) => setCat({ ...cat, name: e.target.value })} required /></Field>
          <Field label="Order" hint="Lower numbers show first"><Input type="number" value={cat.sort} onChange={(e) => setCat({ ...cat, sort: Number(e.target.value) })} /></Field>
          </FormSection>
          <FormSection n={2} title="Team" note="Picking a team moves every service in this category when you save. You can still change single services afterwards. Existing requests stay with their team.">
          <div className="space-y-1.5">
            <div data-slot="field-label" className="text-sm font-medium">Services by team now</div>
            <div className="flex min-h-10 flex-wrap items-center gap-1">{editing?.teams.length ? editing.teams.map((t) => <Tag key={t.team_id} tone="info">{t.name}: {t.services}</Tag>) : <span className="text-sm text-muted-foreground">No services</span>}</div>
          </div>
          <Field label="Assign all services to">
            <NativeSelect value={cat.team_id} onChange={(e) => setCat({ ...cat, team_id: e.target.value })}>
              <option value="">Keep current assignments</option>
              {teams.filter((t) => t.is_active).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </NativeSelect>
          </Field>
          </FormSection>
        </FormDrawer>
      )}
    </PageShell>
  );
}
