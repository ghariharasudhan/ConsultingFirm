"use client";

import { cn } from "@/lib/utils";
import type { ServiceCategory } from "@/lib/data/service-categories";

export function ServiceCategoryFilter({
  categories,
  selectedId,
  onSelect,
}: {
  categories: ServiceCategory[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div role="tablist" aria-label="Filter by category" className="flex flex-wrap gap-2">
      {categories.map((category) => {
        const active = category.id === selectedId;
        return (
          <button
            key={category.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(category.id)}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors",
              active
                ? "border-[#0f3d5c] bg-[#0f3d5c] text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            )}
          >
            {category.label}
          </button>
        );
      })}
    </div>
  );
}
