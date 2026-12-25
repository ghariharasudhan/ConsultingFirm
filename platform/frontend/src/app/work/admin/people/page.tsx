"use client";

import { useQuery } from "@tanstack/react-query";
import { KeyRound, Mail, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { DevLink } from "@/components/shared/auth-frame";
import { Chip, Tag } from "@/components/shared/bits";
import { ActionsHead, Field, FilterBar, PageShell, Person, Pills, RowAction, RowActions, SearchFilter, SelectFilter } from "@/components/shared/kit";
import { ExportButton, ListTable } from "@/components/shared/list-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormDrawer } from "@/components/work/form-drawer";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import type { ExportColumn } from "@/lib/export";
import { dateTime, relative } from "@/lib/format";
import type { AdminCategory, Role, StaffUser, Team } from "@/lib/types";

type TabKey = "staff" | "teams" | "roles";

export default function People() {
  const [tab, setTab] = useState<TabKey>("staff");
  const [devLink, setDevLink] = useState<string | null>(null);
  const teams = useQuery({ queryKey: ["admin", "teams"], queryFn: () => api.get<Team[]>("/admin/teams") });
  const roles = useQuery({ queryKey: ["admin", "roles"], queryFn: () => api.get<Role[]>("/admin/roles") });
  const tabs = <Pills value={tab} onChange={setTab} options={[{ value: "staff", label: "Staff" }, { value: "teams", label: "Teams" }, { value: "roles", label: "Roles" }]} />;
  if (tab === "teams") return <TeamsTab tabs={tabs} teams={teams.data ?? []} />;
  if (tab === "roles") return <RolesTab tabs={tabs} roles={roles.data ?? []} />;
  return <StaffTab tabs={tabs} teams={teams.data ?? []} roles={roles.data ?? []} devLink={devLink} onLink={setDevLink} />;
}

/** The page frame shared by the three tabs; each tab puts its own Add button beside the title. */
function Frame({ tabs, action, children }: { tabs: React.ReactNode; action: React.ReactNode; children: React.ReactNode }) {
  return (
    <PageShell crumbs={[{ label: "Administration" }, { label: "Staff, teams & roles" }]} title="Staff, teams & roles"
      subtitle="Roles hold permissions. Teams are work queues: each service belongs to one team." actions={action}>
      {tabs}
      {children}
    </PageShell>
  );
}

const STATUS_TONE = { Active: "success", Invited: "action", Inactive: "muted" } as const;
const statusOf = (u: StaffUser): keyof typeof STATUS_TONE => (!u.is_active ? "Inactive" : u.has_password ? "Active" : "Invited");

const teamNames = (u: StaffUser) => u.teams.map((t) => `${t.name}${t.is_lead ? " (lead)" : ""}`).join(", ");
const roleNames = (u: StaffUser) => u.roles.map((r) => r.name).join(", ");

const STAFF_EXPORT: { title: string; columns: ExportColumn<StaffUser>[] } = { title: "Staff", columns: [
  { header: "Name", value: (u) => u.full_name }, { header: "Email (user ID)", value: (u) => u.email }, { header: "Phone", value: (u) => u.phone },
  { header: "Roles", value: roleNames }, { header: "Teams", value: teamNames }, { header: "Status", value: statusOf },
  { header: "Last sign-in", value: (u) => (u.last_login_at ? dateTime(u.last_login_at) : "Never") },
] };
const TEAM_EXPORT: { title: string; columns: ExportColumn<Team>[] } = { title: "Teams", columns: [
  { header: "Team", value: (t) => t.name }, { header: "Description", value: (t) => t.description }, { header: "Service categories", value: (t) => t.categories.join(", ") },
  { header: "Members", value: (t) => t.members },
  { header: "Status", value: (t) => (t.is_active ? "Active" : "Inactive") },
] };

type StaffForm = { id?: string; full_name: string; email: string; phone: string; is_active: boolean; role_ids: string[]; teams: { team_id: string; is_lead: boolean }[] };

function StaffTab({ tabs, teams, roles, devLink, onLink }: { tabs: React.ReactNode; teams: Team[]; roles: Role[]; devLink: string | null; onLink: (l: string | null) => void }) {
  const { data = [] } = useQuery({ queryKey: ["admin", "users"], queryFn: () => api.get<StaffUser[]>("/admin/users") });
  const [form, setForm] = useState<StaffForm | null>(null);
  const save = useAction(() => {
    const body = { ...form!, phone: form!.phone || null };
    return form!.id ? api.put<{ dev_link?: string }>(`/admin/users/${form!.id}`, body) : api.post<{ dev_link?: string }>("/admin/users", body);
  }, { success: form?.id ? "Saved" : "Created. A set-password email has been sent.", onDone: (r) => { onLink(r.dev_link ?? null); setForm(null); } });
  const resend = useAction((id: string) => api.post<{ dev_link?: string }>(`/admin/users/${id}/send-link`), { success: "Link sent", onDone: (r) => onLink(r.dev_link ?? null) });
  const set = (patch: Partial<StaffForm>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = data.filter((u) => (!needle || `${u.full_name} ${u.email}`.toLowerCase().includes(needle)) &&
    (!role || u.roles.some((r) => r.id === role)) && (!status || statusOf(u) === status));
  const member = (tid: string) => form?.teams.find((t) => t.team_id === tid);

  return (
    <Frame tabs={tabs} action={<><ExportButton {...STAFF_EXPORT} rows={shown} /><Button onClick={() => setForm({ full_name: "", email: "", phone: "", is_active: true, role_ids: [], teams: [] })}><Plus /> Add staff member</Button></>}>
      <FilterBar active={!!q || !!role || !!status} onReset={() => { setQ(""); setRole(""); setStatus(""); }}>
        <SearchFilter value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email…" aria-label="Search staff" />
        <SelectFilter wrapperClassName="w-52" aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Role [All]</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </SelectFilter>
        <SelectFilter aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Status [All]</option><option>Active</option><option>Invited</option><option>Inactive</option>
        </SelectFilter>
      </FilterBar>
      {devLink && <div className="mb-4"><DevLink href={devLink} /></div>}
      <ListTable rows={shown} exportAs={STAFF_EXPORT} pageKey={`${q}|${role}|${status}`} empty="No staff match."
        head={<><th>Name</th><th>Roles</th><th>Teams</th><th>Status</th><th>Last sign-in</th><ActionsHead /></>}>
        {(u) => (
            <tr key={u.id}>
              <td><Person name={u.full_name} sub={u.email} /></td>
              <td>{roleNames(u) || "—"}</td>
              <td>{teamNames(u) || "—"}</td>
              <td><Chip tone={STATUS_TONE[statusOf(u)]}>{statusOf(u)}</Chip></td>
              <td>{u.last_login_at ? relative(u.last_login_at) : "Never"}</td>
              <RowActions>
                {u.is_active && <RowAction icon={u.has_password ? KeyRound : Mail} label={u.has_password ? `Send ${u.full_name} a password reset link` : `Resend ${u.full_name}'s invite`} disabled={resend.isPending} onClick={() => resend.mutate(u.id)} />}
                <RowAction icon={Pencil} label={`Edit ${u.full_name}`} onClick={() => setForm({ id: u.id, full_name: u.full_name, email: u.email, phone: u.phone ?? "",
                  is_active: u.is_active, role_ids: u.roles.map((r) => r.id), teams: u.teams.map((t) => ({ team_id: t.team_id, is_lead: t.is_lead })) })} />
              </RowActions>
            </tr>
        )}
      </ListTable>
      {form && (
        <FormDrawer open onOpenChange={(o) => !o && setForm(null)} title={form.id ? `Edit ${form.full_name}` : "Add staff member"} busy={save.isPending} onSubmit={() => save.mutate()}
          description={form.id ? undefined : "They get an email with a link to set their password."}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required><Input value={form.full_name} onChange={(e) => set({ full_name: e.target.value })} required /></Field>
            <Field label="Email (user ID)" required><Input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} required /></Field>
            <Field label="Phone"><Input value={form.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={(e) => set({ is_active: e.target.checked })} /> Active</label>
          </div>
          <div>
            <div className="mb-2 text-sm font-medium">Roles</div>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {roles.map((r) => (
                <label key={r.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.role_ids.includes(r.id)} onChange={(e) => set({ role_ids: e.target.checked ? [...form.role_ids, r.id] : form.role_ids.filter((x) => x !== r.id) })} /> {r.name}
                </label>
              ))}
              {roles.length === 0 && <span className="text-sm text-muted-foreground">Add roles first.</span>}
            </div>
          </div>
          <div>
            <div className="mb-2 text-sm font-medium">Teams</div>
            <ul className="space-y-1.5">
              {teams.filter((t) => t.is_active).map((t) => (
                <li key={t.id} className="flex items-center gap-4 text-sm">
                  <label className="flex w-72 items-center gap-2"><input type="checkbox" checked={!!member(t.id)}
                    onChange={(e) => set({ teams: e.target.checked ? [...form.teams, { team_id: t.id, is_lead: false }] : form.teams.filter((x) => x.team_id !== t.id) })} /> {t.name}</label>
                  {member(t.id) && <label className="flex items-center gap-2 text-muted-foreground"><input type="checkbox" checked={member(t.id)!.is_lead}
                    onChange={(e) => set({ teams: form.teams.map((x) => (x.team_id === t.id ? { ...x, is_lead: e.target.checked } : x)) })} /> Team lead</label>}
                </li>
              ))}
              {teams.length === 0 && <li className="text-sm text-muted-foreground">Add teams first.</li>}
            </ul>
          </div>
        </FormDrawer>
      )}
    </Frame>
  );
}

function TeamsTab({ tabs, teams }: { tabs: React.ReactNode; teams: Team[] }) {
  const [form, setForm] = useState<{ id?: string; name: string; description: string; is_active: boolean; category_ids: string[] } | null>(null);
  const { data: cats = [] } = useQuery({ queryKey: ["admin", "categories"], queryFn: () => api.get<AdminCategory[]>("/admin/categories") });
  const save = useAction(() => {
    const body = { name: form!.name, description: form!.description || null, is_active: form!.is_active, category_ids: form!.category_ids };
    return form!.id ? api.put(`/admin/teams/${form!.id}`, body) : api.post("/admin/teams", body);
  }, { success: "Saved", onDone: () => setForm(null) });
  return (
    <Frame tabs={tabs} action={<><ExportButton {...TEAM_EXPORT} rows={teams} /><Button onClick={() => setForm({ name: "", description: "", is_active: true, category_ids: [] })}><Plus /> Add team</Button></>}>
      <ListTable rows={teams} exportAs={TEAM_EXPORT} empty="No teams yet." rowHeight={64} className="mt-4"
        head={<><th>Team</th><th>Service categories</th><th>Members</th><th>Status</th><ActionsHead /></>}>
        {(t) => (
            <tr key={t.id}>
              <td><div className="font-medium">{t.name}</div>{t.description && <div className="text-xs text-muted-foreground">{t.description}</div>}</td>
              <td className="max-w-md">{t.categories.length ? t.categories.join(", ") : <span className="text-muted-foreground">None</span>}</td><td className="tabular">{t.members}</td>
              <td>{t.is_active ? <Chip tone="success">Active</Chip> : <Chip tone="muted">Inactive</Chip>}</td>
              <RowActions><RowAction icon={Pencil} label={`Edit ${t.name}`} onClick={() => setForm({ id: t.id, name: t.name, description: t.description ?? "", is_active: t.is_active, category_ids: [] })} /></RowActions>
            </tr>
        )}
      </ListTable>
      <p className="mt-3 text-xs text-muted-foreground">Add people to teams from the Staff tab.</p>
      {form && (
        <FormDrawer open onOpenChange={(o) => !o && setForm(null)} title={form.id ? "Edit team" : "Add team"} busy={save.isPending} onSubmit={() => save.mutate()}>
          <Field label="Name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
          <Field label="Description"><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active</label>
          <CategoryPicker cats={cats} teamId={form.id} picked={form.category_ids} onChange={(category_ids) => setForm({ ...form, category_ids })} />
        </FormDrawer>
      )}
    </Frame>
  );
}

/** Categories a team does. One it already has stays ticked: every service needs a team, so it moves by ticking it on another. */
function CategoryPicker({ cats, teamId, picked, onChange }: { cats: AdminCategory[]; teamId?: string; picked: string[]; onChange: (ids: string[]) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">Service categories</legend>
      <p className="mt-1 mb-2.5 text-xs text-muted-foreground">Ticking a category gives all its services to this team. New requests come here; existing requests stay with their team. To take a category away, tick it on another team.</p>
      <ul className="space-y-2">
        {cats.map((c) => {
          const mine = !!teamId && c.team_id === teamId;
          return (
            <li key={c.id}>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5" checked={mine || picked.includes(c.id)} disabled={mine}
                  onChange={(e) => onChange(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))} />
                <span>{c.name}
                  <span className="block text-xs text-muted-foreground">{c.teams.length ? c.teams.map((t) => `${t.name}: ${t.services}`).join(" · ") : "No services yet"}</span></span>
              </label>
            </li>
          );
        })}
        {cats.length === 0 && <li className="text-sm text-muted-foreground">Add categories on the Services page first.</li>}
      </ul>
    </fieldset>
  );
}

function RolesTab({ tabs, roles }: { tabs: React.ReactNode; roles: Role[] }) {
  const { data: perms = [] } = useQuery({ queryKey: ["admin", "permissions"], queryFn: () => api.get<{ code: string; label: string }[]>("/admin/permissions") });
  const [form, setForm] = useState<{ id?: string; name: string; description: string; permissions: string[] } | null>(null);
  const save = useAction(() => {
    const body = { name: form!.name, description: form!.description || null, permissions: form!.permissions };
    return form!.id ? api.put(`/admin/roles/${form!.id}`, body) : api.post("/admin/roles", body);
  }, { success: "Saved", onDone: () => setForm(null) });
  const label = (c: string) => perms.find((p) => p.code === c)?.label ?? c;
  const roleExport: { title: string; columns: ExportColumn<Role>[] } = { title: "Roles", columns: [
    { header: "Role", value: (r) => r.name }, { header: "Description", value: (r) => r.description },
    { header: "Permissions", value: (r) => r.permissions.map(label).join(", ") }, { header: "People", value: (r) => r.users },
  ] };
  return (
    <Frame tabs={tabs} action={<><ExportButton {...roleExport} rows={roles} /><Button onClick={() => setForm({ name: "", description: "", permissions: [] })}><Plus /> Add role</Button></>}>
      <ListTable rows={roles} exportAs={roleExport} empty="No roles yet." className="mt-4"
        head={<><th>Role</th><th>Permissions</th><th>People</th><ActionsHead /></>}>
        {(r) => (
            <tr key={r.id}>
              <td>{r.name}{r.description && <div className="text-xs text-muted-foreground">{r.description}</div>}</td>
              <td><div className="flex flex-wrap gap-1">{r.permissions.map((p) => <Tag key={p} tone="info">{label(p)}</Tag>)}</div></td>
              <td className="tabular">{r.users}</td>
              <RowActions>{!r.is_system && <RowAction icon={Pencil} label={`Edit ${r.name}`} onClick={() => setForm({ id: r.id, name: r.name, description: r.description ?? "", permissions: r.permissions })} />}</RowActions>
            </tr>
        )}
      </ListTable>
      {form && (
        <FormDrawer open onOpenChange={(o) => !o && setForm(null)} title={form.id ? "Edit role" : "Add role"} busy={save.isPending} onSubmit={() => save.mutate()}>
          <Field label="Name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
          <Field label="Description"><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <div className="space-y-2">
            {perms.map((p) => (
              <label key={p.code} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.permissions.includes(p.code)}
                  onChange={(e) => setForm({ ...form, permissions: e.target.checked ? [...form.permissions, p.code] : form.permissions.filter((x) => x !== p.code) })} /> {p.label}
              </label>
            ))}
          </div>
        </FormDrawer>
      )}
    </Frame>
  );
}
