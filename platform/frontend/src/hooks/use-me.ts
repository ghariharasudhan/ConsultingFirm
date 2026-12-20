"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";

export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: () => api.get<Me>("/auth/me"), staleTime: 5 * 60_000 });
}

export function hasRole(me: Me | undefined, ...roles: string[]) {
  return !!me && (me.roles.includes("admin") || roles.some((r) => me.roles.includes(r)));
}
