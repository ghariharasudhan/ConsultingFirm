"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Briefcase, Loader2, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { LogoMark } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

const DEV_STAFF = [
  ["lakshmi", "GST lead · reviewer"], ["karthik", "GST member"], ["divya", "GST member · reviewer"],
  ["suresh", "Tax lead · reviewer"], ["anitha", "Tax member"], ["rahul", "Tax member · reviewer"],
  ["fatima", "Corporate lead · reviewer"], ["vignesh", "Corporate member"], ["deepa", "Finance"],
];
const DEV_CUSTOMERS = ["priya@abc-enterprises.example", "meena@kumarsons.example", "arjun.mehta@example.com"];

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const next = params.get("next");
  const [mode, setMode] = useState<"customer" | "staff">(next?.startsWith("/work") ? "staff" : "customer");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    params.get("error") === "not_provisioned" ? "Your account hasn't been set up yet. Ask an administrator." : null,
  );
  const { data: cfg } = useQuery({
    queryKey: ["auth-config"],
    queryFn: () => api.get<{ staff_auth: string; firm_name: string }>("/auth/config"),
  });
  const devStaff = cfg?.staff_auth === "no_password";
  useEffect(() => {
    document.documentElement.dataset.surface = "portal";
    document.documentElement.classList.remove("dark");
  }, []);

  async function signIn(e?: React.FormEvent, staffEmail?: string) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "customer") {
        await api.post("/auth/customer/login", { email, password });
      } else {
        await api.post("/auth/staff/dev-login", { email: staffEmail ?? email });
      }
      qc.clear();
      const home = mode === "customer" ? "/portal" : "/work";
      router.replace(next && next.startsWith(home) ? next : home);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]" data-surface="portal">
      <aside className="relative hidden overflow-hidden bg-[var(--brand-strong)] p-12 text-white lg:flex lg:flex-col">
        <Link href="/" className="flex items-center gap-3">
          <LogoMark className="size-10 [&_rect]:fill-white/10" />
          <span className="text-lg font-semibold">{cfg?.firm_name ?? " "}</span>
        </Link>
        <div className="mt-auto max-w-md">
          <h1 className="text-4xl leading-tight font-semibold">Tax, audit and compliance, handled.</h1>
          <p className="mt-4 text-white/75">
            Request a service, share documents securely, and follow every step until it&apos;s delivered.
          </p>
        </div>
        <svg className="pointer-events-none absolute -right-24 -bottom-24 size-[420px] opacity-20" viewBox="0 0 200 200" aria-hidden>
          <circle cx="100" cy="100" r="90" fill="none" stroke="var(--marigold)" strokeWidth="1.5" />
          <circle cx="100" cy="100" r="60" fill="none" stroke="var(--marigold)" strokeWidth="1.5" />
          <circle cx="100" cy="100" r="30" fill="none" stroke="var(--marigold)" strokeWidth="1.5" />
        </svg>
      </aside>

      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <Link href="/" className="mb-8 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> Back to website
          </Link>
          <h2 className="text-2xl font-semibold">Sign in</h2>
          <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="tablist">
            {([["customer", "I'm a client", UserRound], ["staff", "Firm staff", Briefcase]] as const).map(([m, l, Icon]) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(null); }}
                className={cn("flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors",
                  mode === m ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                <Icon className="size-4" /> {l}
              </button>
            ))}
          </div>

          {mode === "staff" && cfg?.staff_auth === "entra" ? (
            <div className="mt-6">
              <Button asChild className="h-11 w-full text-base">
                <a href="/api/v1/auth/entra/login">Sign in with Microsoft</a>
              </Button>
              <p className="mt-3 text-center text-sm text-muted-foreground">Use your firm Microsoft account.</p>
            </div>
          ) : (
            <form onSubmit={signIn} className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="username" required value={email}
                  onChange={(e) => setEmail(e.target.value)} className="h-11" />
              </div>
              {mode === "customer" && (
                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" type="password" autoComplete="current-password" required value={password}
                    onChange={(e) => setPassword(e.target.value)} className="h-11" />
                </div>
              )}
              {error && <p className="rounded-lg tone-danger px-3 py-2 text-sm" role="alert">{error}</p>}
              <Button type="submit" className="h-11 w-full text-base" disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : <>Continue <ArrowRight /></>}
              </Button>
              {mode === "customer" && (
                <p className="text-center text-sm text-muted-foreground">
                  New client? <Link href="/#contact" className="font-medium text-primary hover:underline">Contact us</Link> and we&apos;ll set up your account.
                </p>
              )}
            </form>
          )}

          {devStaff && (
            <div className="mt-8 rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
              <p className="mb-2 font-semibold tracking-wide uppercase">Development accounts</p>
              {mode === "staff" ? (
                <div className="grid grid-cols-1 gap-1">
                  {DEV_STAFF.map(([u, role]) => (
                    <button key={u} disabled={busy} onClick={() => signIn(undefined, `${u}@acme-advisory.example`)}
                      className="flex justify-between rounded-md px-2 py-1 text-left hover:bg-muted">
                      <span className="font-medium text-foreground capitalize">{u}</span><span>{role}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-1">
                  {DEV_CUSTOMERS.map((c) => (
                    <button key={c} onClick={() => { setEmail(c); setPassword("Welcome@123"); }}
                      className="block w-full rounded-md px-2 py-1 text-left hover:bg-muted">{c}</button>
                  ))}
                  <p className="px-2 pt-1">Password: Welcome@123</p>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
