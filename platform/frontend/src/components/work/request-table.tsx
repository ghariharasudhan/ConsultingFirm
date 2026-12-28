"use client";

import { useQuery } from "@tanstack/react-query";
import { Inbox, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Chip, Empty, OriginChip, PendingChip, SlaBadge, slaText } from "@/components/shared/bits";
import { FilterBar, PageShell, SearchFilter, SelectFilter, Tile, TileBand } from "@/components/shared/kit";
import { ExportButton, ListTable } from "@/components/shared/list-table";
import { Button } from "@/components/ui/button";
import { can, useMe } from "@/hooks/use-me";
import { api } from "@/lib/api";
import type { ExportColumn } from "@/lib/export";
import { date, PENDING_LABEL } from "@/lib/format";
import type { StaffRow } from "@/lib/types";

type TileDef = { key: string; label: string; test: (r: StaffRow) => boolean; tone?: "danger" | "action" | "violet" };

const COMMON: TileDef[] = [
  { key: "all", label: "All", test: () => true },
  { key: "at_risk", label: "SLA at risk or late", test: (r) => r.sla.state === "at_risk" || r.sla.state === "breached", tone: "danger" },
  { key: "waiting", label: "Waiting on customer", test: (r) => r.pending_with === "customer" || r.pending_with === "third_party", tone: "action" },
  { key: "tickets", label: "Open tickets", test: (r) => r.open_tickets > 0, tone: "violet" },
];

const EXPORT_COLUMNS: ExportColumn<StaffRow>[] = [
  { header: "Request", value: (r) => r.number }, { header: "Service", value: (r) => r.service_name }, { header: "Customer", value: (r) => r.customer },
  { header: "Status", value: (r) => r.status.name }, { header: "Pending with", value: (r) => PENDING_LABEL[r.pending_with] ?? r.pending_with },
  { header: "Team", value: (r) => r.team }, { header: "Agent", value: (r) => r.assignee ?? "Not allocated" }, { header: "SLA", value: (r) => slaText(r.sla) },
  { header: "Created by", value: (r) => (r.origin.by === "staff" ? "Agent" : "Customer") }, { header: "Creator", value: (r) => r.origin.name }, { header: "Received by", value: (r) => r.origin.source ?? "Portal" },
  { header: "Open tickets", value: (r) => r.open_tickets }, { header: "Submitted", value: (r) => date(r.submitted_at) },
];

/** A staff list: filter tiles over one /work/requests view, then the table. */
export function RequestList({ view, title, subtitle, extraTiles = [], notice }: {
  view: "my" | "team" | "all"; title: string; subtitle?: string; extraTiles?: TileDef[]; notice?: React.ReactNode;
}) {
  const [closed, setClosed] = useState(false);
  const { data = [], isLoading } = useQuery({
    queryKey: ["work", "requests", view, closed],
    queryFn: () => api.get<StaffRow[]>(`/work/requests?view=${view}&include_closed=${closed}`),
    refetchInterval: 60_000,
  });
  const tiles = [COMMON[0], ...extraTiles, ...COMMON.slice(1)];
  const [tile, setTile] = useState("all");
  const [q, setQ] = useState("");
  const [by, setBy] = useState("");
  const { data: me } = useMe();
  const canCreate = can(me, "work") || can(me, "approve_customers");
  const t = tiles.find((x) => x.key === tile) ?? tiles[0];
  const needle = q.trim().toLowerCase();
  const rows = data.filter((r) => t.test(r) && (!by || r.origin.by === by) && (!needle || `${r.number} ${r.customer} ${r.service_name}`.toLowerCase().includes(needle)));

  const exportAs = { title, columns: EXPORT_COLUMNS };

  return (
    <PageShell crumbs={[{ label: "Work" }, { label: title }]} title={title} subtitle={subtitle} actions={<>
      <ExportButton {...exportAs} rows={rows} />
      {canCreate && <Button asChild><Link href="/work/requests/new"><Plus /> New request</Link></Button>}
    </>}>
      {notice}
      <TileBand className="grid-cols-2 md:grid-cols-3 xl:grid-flow-col xl:auto-cols-fr xl:grid-cols-none">
        {tiles.map((x) => <Tile key={x.key} label={x.label} value={data.filter(x.test).length} tone={x.tone}
          onClick={() => setTile(x.key)} active={tile === x.key} />)}
      </TileBand>
      <FilterBar active={!!q || !!by || closed} onReset={() => { setQ(""); setBy(""); setClosed(false); }}
        aside={<label className="flex items-center gap-2"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /> Include closed</label>}>
        <SearchFilter value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search number, customer…" aria-label="Search requests" />
        <SelectFilter wrapperClassName="w-52" aria-label="Created by" value={by} onChange={(e) => setBy(e.target.value)}>
          <option value="">Created by [All]</option><option value="customer">Customer</option><option value="staff">Agent</option>
        </SelectFilter>
      </FilterBar>
      {!isLoading && rows.length === 0 ? <Empty icon={Inbox} title="Nothing here">{data.length ? "Try another filter." : "New requests show up here."}</Empty> : (
        <ListTable rows={rows} rowHeight={64} exportAs={exportAs} pageKey={`${tile}|${q}|${by}|${closed}`}
          head={<><th>Request</th><th>Customer</th><th>Created by</th><th>Status</th><th>Pending with</th><th>Agent</th><th>SLA</th><th>Tickets</th><th>Submitted</th></>}>
          {(r) => (
              <tr key={r.id}>
                <td><Link href={`/work/requests/${r.id}`} className="font-medium text-link hover:underline">{r.number}</Link>
                  <div className="text-xs text-muted-foreground">{r.service_name}</div></td>
                <td>{r.customer}</td>
                <td><OriginChip origin={r.origin} />{r.origin.by === "staff" && <div className="mt-0.5 text-xs text-muted-foreground">{r.origin.name} · {r.origin.source}</div>}</td>
                <td>{r.status.name}</td>
                <td><PendingChip value={r.pending_with} team={r.assignee ? undefined : r.team} /></td>
                <td>{r.assignee ?? <span className="text-muted-foreground">Not allocated</span>}</td>
                <td><SlaBadge sla={r.sla} /></td>
                <td>{r.open_tickets ? <Chip tone="violet">{r.open_tickets} open</Chip> : <span className="text-muted-foreground">—</span>}</td>
                <td className="tabular">{date(r.submitted_at)}</td>
              </tr>
          )}
        </ListTable>
      )}
    </PageShell>
  );
}
