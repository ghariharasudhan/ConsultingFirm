"use client";

import { useQuery } from "@tanstack/react-query";
import { can, useMe } from "@/hooks/use-me";
import { api } from "@/lib/api";
import type { RegistrationRow } from "@/lib/types";

export type RegistrationState = "pending" | "approved" | "rejected";

/** New-customer registrations in one state, with counts for all. Fetches only for people who can approve customers. */
export function useRegistrations(state: RegistrationState = "pending") {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["registrations", state],
    queryFn: () => api.get<{ items: RegistrationRow[]; counts: Record<string, number> }>(`/work/registrations?state=${state}`),
    enabled: can(me, "approve_customers"),
    refetchInterval: 60_000,
  });
}
