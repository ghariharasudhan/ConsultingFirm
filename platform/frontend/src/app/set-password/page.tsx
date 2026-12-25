"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthFrame, FormError, PasswordInput } from "@/components/shared/auth-frame";
import { Facts } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

type LinkInfo = { email: string; full_name: string; purpose: "set" | "reset"; kind: "staff" | "customer"; customer_number?: string | null };

function SetPassword() {
  const token = useSearchParams().get("token") ?? "";
  const router = useRouter();
  const qc = useQueryClient();
  const info = useQuery({ queryKey: ["password-link", token], queryFn: () => api.get<LinkInfo>(`/auth/password-link?token=${encodeURIComponent(token)}`),
    enabled: !!token, retry: false });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rules = [
    { ok: password.length >= 10, text: "At least 10 characters" },
    { ok: /[a-z]/i.test(password) && /\d/.test(password), text: "A letter and a number" },
    { ok: !!password && password === confirm, text: "Both entries match" },
  ];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rules.every((r) => r.ok)) return setError("Check the password rules below.");
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<{ kind: "staff" | "customer" }>("/auth/set-password", { token, password });
      qc.clear();
      router.replace(r.kind === "customer" ? "/portal" : "/work");
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <AuthFrame>
      <div className="rounded-3xl border bg-card p-6 shadow-[var(--card-shadow)] sm:p-8">
        {!token || info.isError ? (
          <div className="space-y-3">
            <h1 className="text-2xl font-semibold tracking-tight">This link has expired</h1>
            <p className="text-sm text-muted-foreground">{info.error ? errorMessage(info.error) : "The link is incomplete."}</p>
            <Link href="/forgot-password" className="inline-block text-sm font-semibold text-primary hover:underline">Get a new link</Link>
          </div>
        ) : !info.data ? (
          <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
        ) : (
          <form onSubmit={submit} className="space-y-5">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">{info.data.purpose === "set" ? "Welcome — set your password" : "Set a new password"}</h1>
              <p className="mt-1 text-sm text-muted-foreground">Hello {info.data.full_name}.</p>
            </div>
            <Facts className="rounded-xl bg-muted/60 p-4" items={[
              ["User ID", info.data.email],
              ...(info.data.customer_number ? [["Customer number", info.data.customer_number] as [string, string]] : []),
            ]} />
            <div className="space-y-1.5">
              <Label htmlFor="pw">New password</Label>
              <PasswordInput id="pw" value={password} onChange={setPassword} autoComplete="new-password" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw2">Type it again</Label>
              <PasswordInput id="pw2" value={confirm} onChange={setConfirm} autoComplete="new-password" />
            </div>
            <ul className="space-y-1 text-sm">
              {rules.map((r) => (
                <li key={r.text} className={cn("flex items-center gap-2", r.ok ? "text-[var(--tone-success-fg)]" : "text-muted-foreground")}>
                  <Check className={cn("size-4", !r.ok && "opacity-30")} /> {r.text}
                </li>
              ))}
            </ul>
            <FormError>{error}</FormError>
            <Button type="submit" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Set password and sign in</Button>
          </form>
        )}
      </div>
    </AuthFrame>
  );
}

export default function SetPasswordPage() {
  return <Suspense><SetPassword /></Suspense>;
}
