"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck, BarChart3, Briefcase, ClipboardList, FileText, Inbox, LayoutDashboard, LogOut, Moon, Receipt,
  Search, Sun, Users, Wallet, Calculator, Clock,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/shared/bits";
import { NotificationsBell } from "@/components/shared/notifications";
import { ThemeSubmenu } from "@/components/shared/theme-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { hasRole, useMe } from "@/hooks/use-me";
import { api } from "@/lib/api";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./command-palette";

type Item = { href: string; label: string; icon: typeof Inbox; exact?: boolean; count?: number };

export function WorkShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const [dark, setDark] = useState(() => {
    try { return typeof window !== "undefined" && localStorage.getItem("work-theme") === "dark"; } catch { return false; }
  });
  const [palette, setPalette] = useState(false);

  const { data: summary } = useQuery({
    queryKey: ["work", "summary"],
    queryFn: () => api.get<{ counts: Record<string, number> }>("/work/summary"),
    enabled: !!me?.teams?.length,
    refetchInterval: 60_000,
  });
  const c = summary?.counts ?? {};
  useEffect(() => {
    // Portalled UI (menus, dialogs) renders under <body>; tag <html> so it gets this surface's tokens.
    document.documentElement.dataset.surface = "work";
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    try { localStorage.setItem("work-theme", dark ? "dark" : "light"); } catch { /* ignore */ }
    return () => document.documentElement.classList.remove("dark");
  }, [dark]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hasTeam = !!me?.teams?.length;
  const isLead = !!me?.teams?.some((t) => t.is_lead);
  const groups: { title?: string; items: Item[] }[] = [];
  if (hasTeam) {
    groups.push({
      items: [
        { href: "/work", label: "My day", icon: LayoutDashboard, exact: true },
        { href: "/work/queue", label: "Team queue", icon: Inbox, count: c.queue },
        { href: "/work/my", label: "My work", icon: Briefcase, count: c.my_work },
        { href: "/work/requests", label: "All requests", icon: ClipboardList },
      ],
    });
    if (hasRole(me, "reviewer")) groups[0].items.splice(3, 0, { href: "/work/review", label: "Review", icon: BadgeCheck, count: c.pending_review });
  }
  if (isLead) {
    groups.push({ title: "Team", items: [
      { href: "/work/team", label: "Team dashboard", icon: BarChart3, exact: true },
      { href: "/work/team/allocation", label: "Allocation", icon: Users },
    ] });
  }
  if (hasRole(me, "finance")) {
    groups.push({ title: "Finance", items: [
      { href: "/work/finance", label: "Overview", icon: Wallet, exact: true },
      { href: "/work/finance/estimates", label: "Estimates", icon: Calculator },
      { href: "/work/finance/invoices", label: "Invoices", icon: Receipt },
      { href: "/work/finance/payments", label: "Payments to verify", icon: FileText },
      { href: "/work/finance/ageing", label: "Receivables ageing", icon: Clock },
    ] });
    if (!hasTeam) groups[groups.length - 1].items.push({ href: "/work/requests", label: "All requests", icon: ClipboardList });
  }

  const isActive = (i: Item) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/"));

  async function signOut() {
    await api.post("/auth/logout");
    qc.clear();
    router.replace("/login?next=/work");
  }

  return (
    <div data-surface="work" className="flex min-h-dvh bg-background bg-canvas">
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground backdrop-blur-lg md:flex">
        <div className="flex h-12 items-center gap-2 px-3.5">
          <LogoMark className="size-6 [&_rect]:fill-sidebar-logo" />
          <span className="truncate text-[13px] font-semibold">{me?.firm_name}</span>
        </div>
        <button onClick={() => setPalette(true)}
          className="mx-2.5 mb-2 flex items-center gap-2 rounded-md bg-sidebar-hover px-2.5 py-1.5 text-xs text-sidebar-foreground/70 hover:bg-sidebar-chip">
          <Search className="size-3.5" /> Find request
          <kbd className="ml-auto rounded bg-sidebar-chip px-1 font-mono text-[10px]">Ctrl K</kbd>
        </button>
        <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-2" aria-label="Workspace">
          {groups.map((g, gi) => (
            <div key={gi}>
              {g.title && <div className="px-2 pb-1 text-[10.5px] font-semibold tracking-wider text-sidebar-foreground/45 uppercase">{g.title}</div>}
              {g.items.map((i) => (
                <Link key={i.href} href={i.href}
                  className={cn("flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] transition-colors",
                    isActive(i) ? "bg-sidebar-active font-medium text-sidebar-active-foreground" : "text-sidebar-foreground/75 hover:bg-sidebar-hover hover:text-sidebar-foreground")}>
                  <i.icon className="size-4 opacity-80" />
                  <span className="flex-1">{i.label}</span>
                  {!!i.count && <span className="rounded bg-sidebar-chip px-1.5 text-[11px] text-sidebar-chip-foreground tabular">{i.count}</span>}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-2">
          <DropdownMenu>
            <DropdownMenuTrigger className="flex w-full items-center gap-2 rounded-md p-1.5 text-left hover:bg-sidebar-hover">
              <Avatar className="size-7"><AvatarFallback className="bg-sidebar-chip text-[11px] text-sidebar-chip-foreground">{initials(me?.full_name)}</AvatarFallback></Avatar>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium">{me?.full_name}</span>
                <span className="block truncate text-[11px] text-sidebar-foreground/55">{me?.teams?.map((t) => t.name).join(", ") || "Finance"}</span>
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-56">
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{me?.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <ThemeSubmenu />
              <DropdownMenuItem onSelect={() => setDark((d) => !d)}>{dark ? <Sun /> : <Moon />} {dark ? "Light" : "Dark"} mode</DropdownMenuItem>
              <DropdownMenuItem onSelect={signOut}><LogOut /> Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-12 items-center gap-2 border-b bg-card/95 px-4 backdrop-blur">
          <div className="flex items-center gap-2 md:hidden"><LogoMark className="size-6" /></div>
          <nav className="flex gap-1 overflow-x-auto md:hidden">
            {groups.flatMap((g) => g.items).map((i) => (
              <Link key={i.href} href={i.href} className={cn("shrink-0 rounded px-2 py-1 text-xs", isActive(i) && "bg-muted font-medium")}>{i.label}</Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <button onClick={() => setPalette(true)} className="hidden items-center gap-2 rounded-md border px-2 py-1 text-xs text-muted-foreground hover:bg-muted sm:flex">
              <Search className="size-3.5" /> Search requests <kbd className="font-mono text-[10px]">Ctrl K</kbd>
            </button>
            <NotificationsBell className="size-8" />
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-5">{children}</main>
      </div>
      <CommandPalette open={palette} onOpenChange={setPalette} />
    </div>
  );
}

export function WorkTitle({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
