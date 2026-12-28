"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Briefcase } from "lucide-react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/ui/native-select";
import { useMe } from "@/hooks/use-me";
import { api, errorMessage } from "@/lib/api";

function useSwitch() {
  return useMutation({
    mutationFn: (userId: string | null) => (userId ? api.put("/auth/work-as", { user_id: userId }) : api.delete("/auth/work-as")),
    // A full load, so nothing the previous person had on screen or in the cache is left behind.
    onSuccess: () => location.assign("/work"),
    onError: (e) => toast.error(errorMessage(e)),
  });
}

/** "Work as" for administrators, as in the CRM: pick a staff member and the app runs as them until you switch back.
 *  Sits above the menu it changes. */
export function WorkAs() {
  const { data: me } = useMe();
  const { data: people = [] } = useQuery({ queryKey: ["work-as"], enabled: !!me?.can_work_as,
    queryFn: () => api.get<{ id: string; full_name: string; roles: string[] }[]>("/auth/work-as") });
  const change = useSwitch();
  if (!me?.can_work_as) return null;
  const own = me.signed_in_user?.id ?? me.id;
  return (
    <div className="flex flex-col gap-1 px-1.5 pb-3">
      <label htmlFor="work-as" className="flex items-center gap-1.5 text-xs font-medium text-sidebar-muted"><Briefcase className="size-3.5" aria-hidden /> Work as</label>
      <NativeSelect id="work-as" value={me.id} disabled={change.isPending} className="font-medium"
        onChange={(e) => change.mutate(e.target.value === own ? null : e.target.value)}>
        {!people.length && <option value={me.id}>{me.full_name}</option>}
        {people.map((p) => <option key={p.id} value={p.id}>{p.full_name}{p.id === own ? " (me)" : p.roles.length ? ` · ${p.roles.join(", ")}` : ""}</option>)}
      </NativeSelect>
      <BackToMe className="self-start text-xs" />
    </div>
  );
}

/** Shown only while working as someone. */
export function BackToMe({ className }: { className?: string }) {
  const { data: me } = useMe();
  const change = useSwitch();
  if (!me?.signed_in_user) return null;
  return (
    <button type="button" disabled={change.isPending} onClick={() => change.mutate(null)} className={`font-medium text-link hover:underline disabled:opacity-60 ${className ?? ""}`}>
      Back to {me.signed_in_user.full_name}
    </button>
  );
}
