"use client";

import { useQuery } from "@tanstack/react-query";
import { PageTitle } from "@/components/portal/portal-shell";
import { Chip } from "@/components/shared/bits";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { initials } from "@/lib/format";

interface Org {
  id: string; name: string; kind: string; pan: string | null; gstin: string | null; email: string | null;
  phone: string | null; address: string | null; is_admin: boolean;
  members: { id: string; name: string; email: string; is_admin: boolean }[];
}

export default function OrganisationPage() {
  const { data } = useQuery({ queryKey: ["portal", "org"], queryFn: () => api.get<Org[]>("/portal/organisation") });
  if (!data) return <Skeleton className="h-80 rounded-2xl" />;
  return (
    <>
      <PageTitle title="Organisation" subtitle="Your business details and the people who can use this portal." />
      {data.map((o) => (
        <div key={o.id} className="grid gap-6 md:grid-cols-2">
          <section className="rounded-2xl border bg-card p-6">
            <h2 className="text-lg font-semibold">{o.name}</h2>
            <p className="text-sm text-muted-foreground capitalize">{o.kind}</p>
            <dl className="mt-5 space-y-3 text-sm">
              {[["PAN", o.pan], ["GSTIN", o.gstin], ["Email", o.email], ["Phone", o.phone], ["Address", o.address]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v || "—"}</dd></div>
              ))}
            </dl>
            <p className="mt-6 text-xs text-muted-foreground">To change these details, raise a query on any request or contact your account manager.</p>
          </section>
          <section className="rounded-2xl border bg-card p-6">
            <h2 className="font-semibold">People</h2>
            <ul className="mt-4 divide-y">
              {o.members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-3">
                  <Avatar><AvatarFallback className="bg-secondary text-xs font-semibold">{initials(m.name)}</AvatarFallback></Avatar>
                  <span className="flex-1"><span className="block text-sm font-medium">{m.name}</span><span className="text-xs text-muted-foreground">{m.email}</span></span>
                  {m.is_admin && <Chip tone="info">Admin</Chip>}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">Inviting colleagues is coming soon.</p>
          </section>
        </div>
      ))}
    </>
  );
}
