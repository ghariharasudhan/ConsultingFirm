"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AuthFrame } from "@/components/shared/auth-frame";
import { SignInForm } from "@/components/shared/sign-in-form";

function SignIn() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  return (
    <AuthFrame>
      <div className="rounded-3xl border bg-card p-6 shadow-[var(--card-shadow)] sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">Customers and staff sign in with their email and password.</p>
        <SignInForm onSignedIn={(kind) => {
          const home = kind === "customer" ? "/portal" : "/work";
          router.replace(next && next.startsWith(home) ? next : home);
        }} />
      </div>
      <div className="mt-6 rounded-2xl border bg-card/70 p-5 text-sm">
        <p className="font-medium">New customer?</p>
        <p className="mt-1 text-muted-foreground">Register while you request your first service. We approve it and email you your user ID.</p>
        <Link href="/request" className="mt-3 inline-block font-semibold text-primary hover:underline">Request a service →</Link>
      </div>
    </AuthFrame>
  );
}

export default function LoginPage() {
  return <Suspense><SignIn /></Suspense>;
}
