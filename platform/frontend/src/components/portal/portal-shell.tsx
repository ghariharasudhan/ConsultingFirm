"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Building2, LogOut, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { LogoMark } from "@/components/shared/bits";
import { NotificationsBell } from "@/components/shared/notifications";
import { ThemeSubmenu } from "@/components/shared/theme-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/portal", label: "Home", exact: true },
  { href: "/portal/services", label: "Services" },
  { href: "/portal/requests", label: "My requests" },
  { href: "/portal/payments", label: "Payments" },
];

export function PortalShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const org = me?.organisations?.[0];
  useEffect(() => {
    // Portalled UI (menus, dialogs) renders under <body>; tag <html> so it gets this surface's tokens.
    document.documentElement.dataset.surface = "portal";
  }, []);

  async function signOut() {
    await api.post("/auth/logout");
    qc.clear();
    router.replace("/login");
  }

  const active = (href: string, exact?: boolean) => (exact ? path === href : path.startsWith(href));

  return (
    <div data-surface="portal" className="min-h-dvh bg-background bg-canvas">
      <header className="sticky top-0 z-30 border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Link href="/portal" className="flex items-center gap-2.5">
            <LogoMark />
            <span className="hidden font-semibold sm:inline">{me?.firm_name}</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href}
                className={cn("rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active(n.href, n.exact) ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground")}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Button asChild className="hidden h-9 rounded-full px-4 sm:inline-flex">
              <Link href="/portal/services"><Plus /> New request</Link>
            </Button>
            <NotificationsBell />
            <DropdownMenu>
              <DropdownMenuTrigger className="rounded-full focus-visible:outline-2" aria-label="Account menu">
                <Avatar className="size-9"><AvatarFallback className="bg-secondary text-sm font-semibold">{initials(me?.full_name)}</AvatarFallback></Avatar>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel>
                  <div className="font-semibold">{me?.full_name}</div>
                  <div className="text-xs font-normal text-muted-foreground">{org?.name}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => router.push("/portal/organisation")}><Building2 /> Organisation &amp; users</DropdownMenuItem>
                <ThemeSubmenu />
                <DropdownMenuItem onSelect={signOut}><LogOut /> Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-4 pb-2 md:hidden" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}
              className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium",
                active(n.href, n.exact) ? "bg-secondary text-secondary-foreground" : "text-muted-foreground")}>
              {n.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1.5 text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
