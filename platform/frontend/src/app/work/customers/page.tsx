"use client";

import { useQuery } from "@tanstack/react-query";
import { Contact } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Chip, Empty } from "@/components/shared/bits";
import { FilterBar, PageShell, SearchFilter, SelectFilter } from "@/components/shared/kit";
import { ExportButton, ListTable } from "@/components/shared/list-table";
import { api } from "@/lib/api";
import type { ExportColumn } from "@/lib/export";
import { KIND_LABEL } from "@/lib/format";
import type { StaffCustomerRow } from "@/lib/types";

const place = (c: StaffCustomerRow) => [c.city, c.state].filter(Boolean).join(", ");
const EXPORT: { title: string; columns: ExportColumn<StaffCustomerRow>[] } = { title: "Customers", columns: [
  { header: "Number", value: (c) => c.number }, { header: "Customer", value: (c) => c.name }, { header: "Type", value: (c) => KIND_LABEL[c.kind] },
  { header: "Mobile", value: (c) => c.phone }, { header: "Email", value: (c) => c.email }, { header: "PAN", value: (c) => c.pan }, { header: "GSTIN", value: (c) => c.gstin },
  { header: "City / State", value: place }, { header: "Active requests", value: (c) => c.active_requests }, { header: "All requests", value: (c) => c.requests },
] };

export default function Customers() {
  const { data = [], isLoading } = useQuery({ queryKey: ["work", "customers"], queryFn: () => api.get<StaffCustomerRow[]>("/work/customers") });
  const [q, setQ] = useState("");
  const [show, setShow] = useState("");
  const needle = q.trim().toLowerCase();
  const rows = data.filter((c) => (!show || (show === "active") === c.active_requests > 0) &&
    (!needle || [c.number, c.name, c.phone, c.email, c.pan, c.gstin].join(" ").toLowerCase().includes(needle)));
  return (
    <PageShell crumbs={[{ label: "Work" }, { label: "Customers" }]} title="Customers" subtitle="Look up a customer, and record what they tell you by phone, WhatsApp or in person."
      actions={<ExportButton {...EXPORT} rows={rows} />}>
      <FilterBar active={!!q || !!show} onReset={() => { setQ(""); setShow(""); }}>
        <SearchFilter value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, mobile, PAN…" aria-label="Search customers" />
        <SelectFilter wrapperClassName="w-56" aria-label="Requests" value={show} onChange={(e) => setShow(e.target.value)}>
          <option value="">Requests [All]</option><option value="active">With active requests</option><option value="none">No active requests</option>
        </SelectFilter>
      </FilterBar>
      {!isLoading && !data.length ? <Empty icon={Contact} title="No customers yet">They show up here once a registration is approved.</Empty> : (
        <ListTable rows={rows} rowHeight={64} exportAs={EXPORT} pageKey={`${q}|${show}`} empty="No customers match."
          head={<><th>Customer</th><th>Type</th><th>Mobile</th><th>Email</th><th>PAN</th><th>City / State</th><th>Requests</th></>}>
          {(c) => (
            <tr key={c.id}>
              <td><Link href={`/work/customers/${c.id}`} className="font-medium text-link hover:underline">{c.name}</Link><div className="text-xs text-muted-foreground">{c.number}</div></td>
              <td>{KIND_LABEL[c.kind]}</td>
              <td className="tabular">{c.phone ?? "—"}</td>
              <td>{c.email}</td>
              <td className="tabular">{c.pan ?? "—"}</td>
              <td>{place(c) || "—"}</td>
              <td>{c.active_requests ? <Chip tone="info">{c.active_requests} active</Chip> : <span className="text-muted-foreground">None active</span>}</td>
            </tr>
          )}
        </ListTable>
      )}
    </PageShell>
  );
}
