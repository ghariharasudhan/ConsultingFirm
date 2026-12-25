"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/shared/bits";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export type AuthConfig = { firm_name: string; dev_links: boolean };

export function useAuthConfig() {
  return useQuery({ queryKey: ["auth-config"], queryFn: () => api.get<AuthConfig>("/auth/config"), staleTime: Infinity });
}

/** Public pages outside the portal: logo bar on the paper canvas. */
export function AuthFrame({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  const { data: cfg } = useAuthConfig();
  useEffect(() => {
    document.documentElement.dataset.surface = "portal";
    document.documentElement.classList.remove("dark");
  }, []);
  return (
    <div data-surface="portal" className="min-h-dvh bg-background bg-canvas">
      <header className="mx-auto flex h-16 max-w-6xl items-center px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5"><LogoMark /><span className="font-semibold">{cfg?.firm_name}</span></Link>
      </header>
      <main className={cn("mx-auto px-4 pt-6 pb-16 sm:px-6", wide ? "max-w-6xl" : "max-w-md")}>{children}</main>
    </div>
  );
}

export function PasswordInput({ id, value, onChange, autoComplete = "current-password", invalid }: {
  id: string; value: string; onChange: (v: string) => void; autoComplete?: string; invalid?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete} required aria-invalid={invalid || undefined} className="h-11 pr-16" />
      <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}
        className="absolute inset-y-0 right-2 my-auto h-7 rounded-md px-2 text-xs font-semibold text-primary hover:bg-accent">
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="rounded-lg tone-danger px-3 py-2 text-sm">{children}</p>;
}

export function DevLink({ href }: { href?: string | null }) {
  if (!href) return null;
  return (
    <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
      Development: no email server is set, so here is the link from the email:{" "}
      <a href={href} className="font-medium break-all text-primary underline">{href}</a>
    </p>
  );
}
