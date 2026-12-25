"use client";

import { useQuery } from "@tanstack/react-query";
import { UserCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DevLink } from "@/components/shared/auth-frame";
import { Chip, Empty, FileLink } from "@/components/shared/bits";
import { Card, Facts, NextStep, PageShell, Tile, TileBand } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";
import { type RegistrationState as State, useRegistrations } from "@/hooks/use-registrations";
import { api } from "@/lib/api";
import { dateTime, KIND_LABEL, relative } from "@/lib/format";
import type { RegistrationDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

const TONE = { pending: "action", approved: "success", rejected: "danger" } as const;

export default function Approvals() {
  const [state, setState] = useState<State>("pending");
  const [picked, setPicked] = useState<string | null>(null);
  const { data } = useRegistrations(state);
  const items = data?.items ?? [];
  const current = picked ?? items[0]?.id ?? null;
  return (
    <PageShell crumbs={[{ label: "Work" }, { label: "Customer approvals" }]} title="Customer approvals" subtitle="New customers register with their first request. Approving creates the customer, their user ID and the request together.">
      <TileBand className="max-w-2xl grid-cols-3">
        {(["pending", "approved", "rejected"] as State[]).map((s) => (
          <Tile key={s} label={s === "pending" ? "Waiting for approval" : s === "approved" ? "Approved" : "Rejected"} value={data?.counts[s] ?? 0}
            tone={s === "pending" && data?.counts[s] ? "action" : undefined} active={state === s} onClick={() => { setState(s); setPicked(null); }} />
        ))}
      </TileBand>
      {items.length === 0 && !picked ? <Empty icon={UserCheck} title={state === "pending" ? "No one is waiting" : "Nothing here"} /> : (
        <div className="grid items-start gap-5 lg:grid-cols-[360px_1fr]">
          <ul className="space-y-2">
            {items.map((r) => (
              <li key={r.id}>
                <button onClick={() => setPicked(r.id)} className={cn("w-full rounded-2xl border bg-glass-card p-4 text-left transition-colors hover:border-primary/40",
                  current === r.id && "border-primary ring-1 ring-primary/40")}>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">{r.number}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{relative(r.created_at)}</span>
                  </div>
                  <div className="mt-1 font-semibold">{r.business_name || r.full_name}</div>
                  <div className="text-sm text-muted-foreground">{r.full_name} · {r.email}</div>
                  <div className="mt-1.5 text-sm">{r.service_name}</div>
                </button>
              </li>
            ))}
          </ul>
          {current && <Detail key={current} id={current} pin={() => setPicked(current)} />}
        </div>
      )}
    </PageShell>
  );
}

function Detail({ id, pin }: { id: string; pin: () => void }) {
  const { data: r } = useQuery({ queryKey: ["registration", id], queryFn: () => api.get<RegistrationDetail>(`/work/registrations/${id}`) });
  const [reason, setReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);
  const approve = useAction(() => api.post<{ request_id: string; dev_link?: string }>(`/work/registrations/${id}/approve`),
    { success: "Approved. The customer has been emailed.", onDone: (res) => setDevLink(res.dev_link ?? null) });
  const reject = useAction(() => api.post(`/work/registrations/${id}/reject`, { reason }), { success: "Rejected. The customer has been emailed." });
  if (!r) return null;
  return (
    <div className="space-y-4">
      <Card title={r.business_name || r.full_name} subtitle={`${r.number} · sent ${dateTime(r.created_at)}`}
        actions={<Chip tone={TONE[r.state]}>{r.state === "pending" ? "Waiting for approval" : r.state === "approved" ? "Approved" : "Rejected"}</Chip>}>
        <Facts items={[["Contact", r.full_name], ["Email (user ID)", r.email], ["Mobile", r.phone], ["Customer type", KIND_LABEL[r.customer_kind]],
          ["Business type", r.business_type], ["PAN", r.pan], ["GSTIN", r.gstin], ["City / State", [r.city, r.state_name].filter(Boolean).join(", ")]]} />
      </Card>
      <Card title="Request" subtitle={r.service_name}>
        <Facts items={[...r.answers.map((a) => [a.label, a.value] as [string, string]), ["Urgency", r.urgency]]} />
        {r.note && <p className="mt-3 rounded-lg bg-muted/60 p-3 text-sm whitespace-pre-line">{r.note}</p>}
      </Card>
      <Card title="Documents uploaded" subtitle={`${r.documents.length} file${r.documents.length === 1 ? "" : "s"}`}>
        {r.documents.length === 0 ? <p className="text-sm text-muted-foreground">None. The customer can upload them after approval.</p> : (
          <ul className="space-y-2">{r.documents.map((d) => <li key={d.id} className="flex flex-wrap items-center gap-2 text-sm"><span className="w-56 font-medium">{d.name}</span><FileLink file={d} type={d.document_type} /></li>)}</ul>
        )}
      </Card>
      {r.state === "pending" ? (
        <NextStep title="Next step">
          {r.email_has_account && <p className="mb-2 font-medium text-[var(--tone-danger-fg)]">This email already has an account. Reject and ask the customer to sign in.</p>}
          <p>Approve to create customer, user ID {r.email} and the {r.service_name} request in the service team&apos;s queue. The customer gets an email to set a password.</p>
          {rejecting ? (
            <div className="mt-3 space-y-2">
              <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (emailed to the customer)" maxLength={1000} className="bg-card" />
              <div className="flex gap-2">
                <Button variant="destructive" disabled={reason.trim().length < 5 || reject.isPending} onClick={() => { pin(); reject.mutate(); }}>Reject and email</Button>
                <Button variant="ghost" onClick={() => setRejecting(false)}>Back</Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex gap-2">
              <Button disabled={approve.isPending || r.email_has_account} onClick={() => { pin(); approve.mutate(); }}>Approve and create</Button>
              <Button variant="outline" className="bg-card" onClick={() => setRejecting(true)}>Reject with reason</Button>
            </div>
          )}
        </NextStep>
      ) : (
        <NextStep tone={r.state === "approved" ? "success" : "danger"} title={r.state === "approved" ? "Approved" : "Rejected"}>
          {r.decided_by} · {dateTime(r.decided_at)}
          {r.request && <> · request <Link href={`/work/requests/${r.request.id}`} className="font-semibold underline">{r.request.number}</Link></>}
          {r.reject_reason && <p className="mt-1">Reason: {r.reject_reason}</p>}
          {devLink && <div className="mt-2"><DevLink href={devLink} /></div>}
        </NextStep>
      )}
    </div>
  );
}
