"use client";

import { useEffect, useMemo } from "react";
import { useMe } from "@/hooks/use-me";
import { cn } from "@/lib/utils";

/** Picks one of the teams the user leads; auto-selects the first. */
export function useLeadTeam(value: string | null, set: (id: string) => void) {
  const { data: me } = useMe();
  const led = useMemo(() => me?.teams?.filter((t) => t.is_lead) ?? [], [me]);
  useEffect(() => { if (!value && led[0]) set(led[0].id); }, [value, led, set]);
  return led;
}

export function TeamTabs({ teams, value, onChange }: { teams: { id: string; name: string }[]; value: string | null; onChange: (id: string) => void }) {
  if (teams.length < 2) return null;
  return (
    <div className="flex gap-1">
      {teams.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)}
          className={cn("rounded-md border px-2.5 py-1 text-xs", value === t.id ? "border-primary bg-secondary font-medium" : "bg-card hover:bg-muted")}>{t.name}</button>
      ))}
    </div>
  );
}
