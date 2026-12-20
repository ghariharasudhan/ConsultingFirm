"use client";

import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StatusChip } from "@/components/shared/bits";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import type { StaffRow } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Ctrl+K: jump to any request by number or customer name. */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 150);
    return () => clearTimeout(t);
  }, [q]);
  const { data = [] } = useQuery({
    queryKey: ["palette", debounced],
    queryFn: () => api.get<StaffRow[]>(`/work/requests?limit=12&q=${encodeURIComponent(debounced)}`),
    enabled: open,
  });
  const go = (r: StaffRow) => { setQ(""); setIdx(0); onOpenChange(false); router.push(`/work/requests/${r.id}`); };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setQ(""); setIdx(0); } onOpenChange(o); }}>
      <DialogContent className="top-[20%] translate-y-0 gap-0 p-0 sm:max-w-xl" showCloseButton={false} data-surface="work">
        <DialogTitle className="sr-only">Find a request</DialogTitle>
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="size-4 text-muted-foreground" />
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setIdx(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(i + 1, data.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
              if (e.key === "Enter" && data[idx]) go(data[idx]);
            }}
            placeholder="Request number or customer…" className="h-11 flex-1 bg-transparent text-sm outline-none" />
        </div>
        <div className="max-h-80 overflow-y-auto p-1">
          {!data.length && <p className="p-6 text-center text-sm text-muted-foreground">No matching requests</p>}
          {data.map((r, i) => (
            <button key={r.id} onMouseEnter={() => setIdx(i)} onClick={() => go(r)}
              className={cn("flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-sm", i === idx && "bg-muted")}>
              <span className="w-32 font-mono text-xs">{r.number}</span>
              <span className="min-w-0 flex-1 truncate">{r.customer} · <span className="text-muted-foreground">{r.service}</span></span>
              <StatusChip value={r.status} />
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
