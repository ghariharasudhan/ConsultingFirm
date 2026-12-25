"use client";

import { Download, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DataTable } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { useFitPageSize } from "@/hooks/use-fit-page-size";
import { errorMessage } from "@/lib/api";
import { exportRows, type ExportColumn } from "@/lib/export";
import { cn } from "@/lib/utils";

/** "Export to Excel" for a list. Pass every filtered row, not just the visible page. */
export function ExportButton<T>({ title, columns, rows, size }: {
  title: string; columns: ExportColumn<T>[]; rows: T[]; size?: React.ComponentProps<typeof Button>["size"];
}) {
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      await exportRows(title, columns, rows);
      toast.success("Export downloaded.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button type="button" variant="outline" size={size} disabled={busy || !rows.length} onClick={run}>
      {busy ? <Loader2 className="animate-spin" /> : <Download />} Export to Excel
    </Button>
  );
}

function Pager({ skip, limit, total, onPage }: { skip: number; limit: number; total: number; onPage: (skip: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  const cur = Math.floor(skip / limit) + 1;
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((p) => p === 1 || p === pages || Math.abs(p - cur) <= 1);
  const btn = "h-10 min-w-10 rounded-md border border-input bg-card text-xs disabled:cursor-default disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-2 border-t px-6 py-3.5 text-xs text-muted-foreground">
      <span>Showing {total ? skip + 1 : 0}–{Math.min(skip + limit, total)} of {total}</span>
      <span className="flex-1" />
      <button type="button" className={btn} disabled={cur === 1} onClick={() => onPage(skip - limit)} aria-label="Previous page">‹</button>
      {nums.map((p, i) => (
        <span key={p} className="contents">
          {i > 0 && p - nums[i - 1] > 1 && <span aria-hidden>…</span>}
          <button type="button" aria-label={`Page ${p}`} aria-current={p === cur ? "page" : undefined} onClick={() => onPage((p - 1) * limit)}
            className={cn(btn, p === cur && "border-primary bg-primary text-primary-foreground")}>{p}</button>
        </span>
      ))}
      <button type="button" className={btn} disabled={cur === pages} onClick={() => onPage(skip + limit)} aria-label="Next page">›</button>
    </div>
  );
}

/**
 * The standard list: export row, table, page numbers. The page size fits the window. `children` draws one row
 * (index counts across pages). Change `pageKey` when the filters change, to go back to page 1.
 */
export function ListTable<T>({ rows, head, children, exportAs, pageKey = "", empty = "Nothing here.", rowHeight = 62, className }: {
  rows: T[]; head: React.ReactNode; children: (row: T, index: number) => React.ReactNode;
  exportAs?: { title: string; columns: ExportColumn<T>[] }; pageKey?: string; empty?: string; rowHeight?: number; className?: string;
}) {
  const limit = useFitPageSize(rowHeight, exportAs ? 52 : 0);
  const [page, setPage] = useState({ key: pageKey, skip: 0 });
  // A shorter list or a resized window can leave the position past the end or between pages.
  const wanted = page.key === pageKey ? page.skip : 0;
  const skip = Math.floor(Math.min(wanted, Math.max(0, rows.length - 1)) / limit) * limit;
  return (
    <DataTable className={className}
      header={exportAs && <div className="flex justify-end px-5 py-2.5 sm:px-6"><ExportButton size="sm" rows={rows} {...exportAs} /></div>}
      footer={<Pager skip={skip} limit={limit} total={rows.length} onPage={(s) => setPage({ key: pageKey, skip: s })} />}>
      <thead><tr>{head}</tr></thead>
      <tbody>
        {rows.slice(skip, skip + limit).map((r, i) => children(r, skip + i))}
        {rows.length === 0 && <tr><td colSpan={99} className="text-center text-muted-foreground">{empty}</td></tr>}
      </tbody>
    </DataTable>
  );
}
