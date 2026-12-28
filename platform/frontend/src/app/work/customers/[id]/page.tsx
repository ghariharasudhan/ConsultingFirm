"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2, NotebookPen, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Chip, OriginChip, PendingChip } from "@/components/shared/bits";
import { Card, Facts, PageShell } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { CustomerDrawer, NoteDrawer } from "@/components/work/customer-drawer";
import { api } from "@/lib/api";
import { date, dateTime, KIND_LABEL } from "@/lib/format";
import type { StaffCustomer } from "@/lib/types";

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const { data: c, isError } = useQuery({ queryKey: ["work", "customer", id], queryFn: () => api.get<StaffCustomer>(`/work/customers/${id}`) });
  const [open, setOpen] = useState<"edit" | "note" | null>(null);
  if (isError) return <PageShell title="Customer not found"><Link href="/work/customers" className="text-primary underline">Customers</Link></PageShell>;
  if (!c) return <Loader2 className="mx-auto mt-10 size-6 animate-spin text-muted-foreground" />;
  return (
    <PageShell crumbs={[{ label: "Customers", href: "/work/customers" }, { label: c.number }]} title={c.name} subtitle={`${c.number} · customer since ${date(c.created_at)}`}
      actions={c.can_edit && <>
        <Button variant="outline" onClick={() => setOpen("note")}><NotebookPen /> Add note</Button>
        <Button variant="outline" onClick={() => setOpen("edit")}><Pencil /> Update details</Button>
        <Button asChild><Link href={`/work/requests/new?customer=${c.id}`}><Plus /> New request</Link></Button>
      </>}>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-4">
          <Card title="Details">
            <Facts className="sm:grid-cols-3" items={[["Contact person", c.contact_name], ["Mobile", c.phone], ["Contact email", c.email], ["Customer type", KIND_LABEL[c.kind]],
              ["Business type", c.business_type], ["City / State", [c.city, c.state].filter(Boolean).join(", ")], ["PAN", c.pan], ["GSTIN", c.gstin]]} />
          </Card>
          <Card title="Requests" subtitle={`${c.requests.length} you can open`} bodyClassName="p-0">
            <ul className="divide-y">
              {c.requests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                  <span className="min-w-0 flex-1"><Link href={`/work/requests/${r.id}`} className="font-medium text-link hover:underline">{r.number}</Link>
                    <span className="block text-xs text-muted-foreground">{r.service_name} · {date(r.submitted_at)}</span></span>
                  <OriginChip origin={r.origin} />
                  <span>{r.status.name}</span>
                  {r.pending_with !== "none" && <PendingChip value={r.pending_with} team={r.assignee ? undefined : r.team} />}
                </li>
              ))}
              {!c.requests.length && <li className="px-5 py-3 text-sm text-muted-foreground">None.</li>}
            </ul>
          </Card>
          <Card title="Portal sign-in">
            {c.login ? <Facts className="sm:grid-cols-3" items={[["User ID", c.login.email],
              ["Status", <Chip key="s" tone={c.login.has_password ? "success" : "action"}>{c.login.has_password ? "Active" : "Password not set yet"}</Chip>],
              ["Last sign-in", c.login.last_login_at ? dateTime(c.login.last_login_at) : "Never"]]} /> : <p className="text-sm text-muted-foreground">No portal user.</p>}
          </Card>
        </div>
        <Card title="Notes and changes" subtitle="What we were told, and who recorded it">
          <ol className="space-y-4">
            {c.updates.map((u) => (
              <li key={u.id} className="text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Chip tone="info">{u.source}</Chip>{u.by} · {dateTime(u.at)}</div>
                {u.note && <p className="mt-1.5 whitespace-pre-line">{u.note}</p>}
                {u.changes.map((x) => <div key={x.label} className="mt-1"><span className="text-muted-foreground">{x.label}:</span> <s className="text-muted-foreground">{x.from ?? "empty"}</s> → <b className="font-medium">{x.to ?? "empty"}</b></div>)}
              </li>
            ))}
            {!c.updates.length && <li className="text-sm text-muted-foreground">Nothing recorded yet.</li>}
          </ol>
        </Card>
      </div>
      {open === "edit" && <CustomerDrawer c={c} onClose={() => setOpen(null)} />}
      {open === "note" && <NoteDrawer id={c.id} onClose={() => setOpen(null)} />}
    </PageShell>
  );
}
