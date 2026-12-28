"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ClipboardList, IndianRupee, MessageCircleQuestion } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Chip, Empty, OriginChip } from "@/components/shared/bits";
import { PageShell, Tile, TileBand } from "@/components/shared/kit";
import { ListTable } from "@/components/shared/list-table";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api";
import { date, money } from "@/lib/format";
import type { CustomerRow } from "@/lib/types";

type Filter = "open" | "action" | "closed";

export default function PortalHome() {
  const { data: me } = useMe();
  const { data: rows = [], isLoading } = useQuery({ queryKey: ["portal", "requests"], queryFn: () => api.get<CustomerRow[]>("/portal/requests") });
  const [filter, setFilter] = useState<Filter>("open");
  const needs = rows.filter((r) => r.payment_due || r.estimate_due || r.questions);
  const shown = rows.filter((r) => filter === "open" ? !r.closed : filter === "closed" ? r.closed : r.payment_due || r.estimate_due || r.questions);

  return (
    <PageShell title={`Hello, ${me?.full_name?.split(" ")[0] ?? ""}`} subtitle={me?.customer ? `${me.customer.name} · ${me.customer.number}` : undefined}
      actions={<Button asChild><Link href="/portal/services">Request a service</Link></Button>}>
      {needs.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">Needs your action</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {needs.map((r) => (
              <Link key={r.id} href={`/portal/requests/${r.id}`}
                className="flex items-center gap-4 rounded-2xl border tone-danger p-4 transition-colors hover:border-current/30">
                {r.payment_due || r.estimate_due ? <IndianRupee className="size-6 shrink-0" /> : <MessageCircleQuestion className="size-6 shrink-0" />}
                <span className="min-w-0 flex-1 text-foreground">
                  <span className="block font-semibold">{r.payment_due ? `Pay ${money(r.payment_due)}` : r.estimate_due ? `Approve estimate of ${money(r.estimate_due)}` : `Answer ${r.questions} question${r.questions > 1 ? "s" : ""}`}</span>
                  <span className="block truncate text-sm text-muted-foreground">{r.service_name} · {r.number}</span>
                </span>
                <ArrowRight className="size-4 shrink-0" />
              </Link>
            ))}
          </div>
        </section>
      )}
      <TileBand className="grid-cols-3 sm:max-w-xl">
        <Tile label="In progress" value={rows.filter((r) => !r.closed).length} onClick={() => setFilter("open")} active={filter === "open"} />
        <Tile label="Needs you" value={needs.length} tone={needs.length ? "danger" : undefined} onClick={() => setFilter("action")} active={filter === "action"} />
        <Tile label="Closed" value={rows.filter((r) => r.closed).length} onClick={() => setFilter("closed")} active={filter === "closed"} />
      </TileBand>
      {!isLoading && shown.length === 0 ? (
        <Empty icon={ClipboardList} title={rows.length ? "Nothing here" : "No requests yet"}>
          {rows.length ? "Try another filter." : <Link href="/portal/services" className="text-primary underline">Request your first service</Link>}
        </Empty>
      ) : (
        <ListTable rows={shown} pageKey={filter}
          head={<><th>Request</th><th>Service</th><th>Created by</th><th>Status</th><th>Submitted</th><th>Last update</th></>}>
          {(r) => (
              <tr key={r.id}>
                <td><Link href={`/portal/requests/${r.id}`} className="font-medium text-link hover:underline">{r.number}</Link></td>
                <td>{r.service_name}</td>
                <td><OriginChip origin={r.origin} portal />{r.origin.source && <div className="mt-0.5 text-xs text-muted-foreground">Received by: {r.origin.source}</div>}</td>
                <td><Chip tone={r.payment_due || r.estimate_due || r.questions ? "danger" : r.closed ? "success" : "info"}>{r.status.label}</Chip></td>
                <td className="tabular">{date(r.submitted_at)}</td>
                <td className="tabular">{date(r.updated_at)}</td>
              </tr>
          )}
        </ListTable>
      )}
    </PageShell>
  );
}
