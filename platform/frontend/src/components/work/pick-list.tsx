"use client";

import { Check, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type PickItem = { id: string; title: string; sub: string; search?: string };

const SHOWN = 6;

/** Search a long list and pick one. The chosen one replaces the search until "Change" is pressed. */
export function PickList({ label, placeholder, items, value, onChange, loading, empty, autoFocus }: {
  label: string; placeholder: string; items: PickItem[]; value: string; onChange: (id: string) => void; loading?: boolean; empty: string; autoFocus?: boolean;
}) {
  const [q, setQ] = useState("");
  const chosen = items.find((i) => i.id === value);
  if (chosen) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-primary bg-card px-3 py-2.5">
        <Check className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1 text-sm"><span className="block font-medium">{chosen.title}</span><span className="block text-xs text-muted-foreground">{chosen.sub}</span></span>
        <Button type="button" size="sm" variant="outline" aria-label={`Change ${label.toLowerCase()}`} onClick={() => onChange("")}>Change</Button>
      </div>
    );
  }
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = items.filter((i) => { const text = `${i.title} ${i.sub} ${i.search ?? ""}`.toLowerCase(); return words.every((w) => text.includes(w)); });
  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={label} className="pl-9" autoFocus={autoFocus} />
      </div>
      <ul className="mt-2 divide-y overflow-hidden rounded-lg border bg-card">
        {found.slice(0, SHOWN).map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => { onChange(i.id); setQ(""); }} className="block w-full px-3 py-2 text-left text-sm hover:bg-row-hover focus-visible:bg-row-hover">
              <span className="block font-medium">{i.title}</span><span className="block text-xs text-muted-foreground">{i.sub}</span>
            </button>
          </li>
        ))}
        {!found.length && <li className="px-3 py-2 text-sm text-muted-foreground">{loading ? "Loading…" : items.length ? "No match." : empty}</li>}
        {found.length > SHOWN && <li className="px-3 py-2 text-xs text-muted-foreground">{found.length - SHOWN} more. Type to narrow the list.</li>}
      </ul>
    </div>
  );
}
