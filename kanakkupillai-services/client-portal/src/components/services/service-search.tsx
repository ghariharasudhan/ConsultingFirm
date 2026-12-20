"use client";

import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";

export function ServiceSearch({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search services..."
        aria-label="Search services"
        className="h-10 pl-9"
      />
    </div>
  );
}
