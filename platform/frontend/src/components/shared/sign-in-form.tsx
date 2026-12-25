"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { FormError, PasswordInput } from "@/components/shared/auth-frame";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/api";

/** Email + password sign-in, used on the sign-in page and on "Request a service". */
export function SignInForm({ onSignedIn, idPrefix = "signin" }: {
  onSignedIn: (kind: "staff" | "customer") => void; idPrefix?: string;
}) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<{ kind: "staff" | "customer" }>("/auth/login", { email, password, remember });
      qc.clear();
      onSignedIn(r.kind);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-email`}>Email (your user ID)</Label>
        <Input id={`${idPrefix}-email`} type="email" value={email} onChange={(e) => setEmail(e.target.value)}
          autoComplete="username" required className="h-11" />
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor={`${idPrefix}-password`}>Password</Label>
          <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">Forgot password?</Link>
        </div>
        <PasswordInput id={`${idPrefix}-password`} value={password} onChange={setPassword} invalid={!!error} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={remember} onCheckedChange={(v) => setRemember(v === true)} /> Keep me signed in
      </label>
      <FormError>{error}</FormError>
      <Button type="submit" className="w-full" disabled={busy}>
        {busy && <Loader2 className="animate-spin" />} Sign in
      </Button>
    </form>
  );
}
