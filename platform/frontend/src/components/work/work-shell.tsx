"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Boxes, FileStack, Briefcase, ChevronDown, ClipboardList, Contact, Inbox, ListChecks, LogOut, Moon, PanelLeftClose, PanelLeftOpen, Sun, UserCheck, Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/shared/bits";
import { ThemeSubmenu } from "@/components/shared/theme-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BackToMe, WorkAs } from "@/components/work/work-as";
import { can, useMe } from "@/hooks/use-me";
import { useRegistrations } from "@/hooks/use-registrations";
import { useMediaQuery } from "@/hooks/use-media-query";
import { api } from "@/lib/api";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";

type Item = { href: string; label: string; icon: typeof Inbox; exact?: boolean; count?: number; urgent?: boolean };

/** How many records a menu item holds. Amber when someone is waiting for a decision. */
function CountBadge({ count, urgent, className }: { count: number; urgent?: boolean; className?: string }) {
  return (
    <span className={cn(urgent ? "tone-action" : "tone-info", "grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full px-1 text-2xs font-semibold tabular", className)}>
      {count > 99 ? "99+" : count}<span className="sr-only"> open</span>
    </span>
  );
}

export function WorkShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const waiting = useRegistrations().data?.counts.pending ?? 0;
  const { data: counts } = useQuery({ queryKey: ["work", "counts"], enabled: me?.kind === "staff", refetchInterval: 60_000,
    queryFn: () => api.get<{ my: number; team: number; all: number }>("/work/counts") });
  // Icon rail, as in the CRM: by choice, or always between 768 and 1100px (no toggle there).
  const { sidebarCollapsed: collapsed, toggleSidebar } = useUi();
  const midWidth = useMediaQuery("(min-width: 768px) and (max-width: 1100px)");
  const rail = collapsed || midWidth;
  const [dark, setDark] = useState(() => {
    try { return typeof window !== "undefined" && localStorage.getItem("work-theme") === "dark"; } catch { return false; }
  });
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
    if (me && me.kind !== "staff") router.replace("/portal");
  }, [me, router]);

  const work: Item[] = [{ href: "/work", label: "My work", icon: Briefcase, exact: true, count: counts?.my }];
  if (me?.teams?.length) work.push({ href: "/work/queue", label: "Team queue", icon: Inbox, count: counts?.team });
  if (can(me, "view_all")) work.push({ href: "/work/all", label: "All requests", icon: ClipboardList, count: counts?.all });
  if (["work", "view_all", "payments", "review", "approve_customers"].some((p) => can(me, p))) work.push({ href: "/work/customers", label: "Customers", icon: Contact });
  if (can(me, "approve_customers")) work.push({ href: "/work/approvals", label: "Customer approvals", icon: UserCheck, count: waiting, urgent: true });
  const admin: Item[] = [];
  if (can(me, "manage_catalog")) admin.push({ href: "/work/admin/services", label: "Services", icon: Boxes },
    { href: "/work/admin/document-types", label: "Document types", icon: FileStack });
  if (can(me, "manage_users")) admin.push({ href: "/work/admin/people", label: "Staff, teams & roles", icon: Users });
  if (can(me, "manage_statuses")) admin.push({ href: "/work/admin/statuses", label: "Status master", icon: ListChecks });
  const groups = [{ title: "Work", items: work }, ...(admin.length ? [{ title: "Administration", items: admin }] : [])];

  const isActive = (i: Item) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/"));

  async function signOut() {
    await api.post("/auth/logout");
    qc.clear();
    router.replace("/login");
  }

  return (
    <div data-surface="work" className="flex min-h-dvh bg-background bg-canvas">
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col overflow-x-hidden overflow-y-auto border-r border-glass-line bg-sidebar py-4 text-sidebar-foreground backdrop-blur-[18px] md:flex",
        rail ? "w-16 px-2" : "w-60 px-3")}>
        <div className={cn("flex items-center gap-1.5 pb-3.5", rail && "justify-center")}>
          {!(collapsed && !midWidth) && (
            <Link href="/work" aria-label={me?.firm_name} className={cn("flex min-w-0 items-center gap-2.5 py-1", !rail && "flex-1 px-2")}>
              <LogoMark className="size-7 shrink-0 [&_rect]:fill-sidebar-logo" />
              {!rail && <span className="truncate text-base font-bold tracking-tight text-sidebar-title">{me?.firm_name}</span>}
            </Link>
          )}
          <button type="button" onClick={toggleSidebar} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden size-8 shrink-0 place-items-center rounded-lg text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-foreground min-[1101px]:grid">
            {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
          </button>
        </div>
        {!rail && <WorkAs />}
        <nav className="flex flex-col gap-0.5" aria-label="Workspace">
          {groups.map((g, gi) => (
            <div key={g.title} className={cn("flex flex-col gap-0.5", rail && gi > 0 && "mt-2")}>
              <div className={cn("px-2.5 pb-1 text-xs font-medium text-sidebar-muted", gi > 0 && "pt-3", rail && "hidden")}>{g.title}</div>
              {g.items.map((i) => (
                <Link key={i.href} href={i.href} aria-current={isActive(i) ? "page" : undefined} title={rail ? i.label : undefined}
                  className={cn("relative flex items-center gap-2.5 rounded-lg py-2.5 text-sm transition-colors", rail ? "justify-center" : "px-3",
                    isActive(i) ? "bg-sidebar-active font-semibold text-sidebar-active-foreground" : "hover:bg-sidebar-hover")}>
                  <i.icon className="size-4 shrink-0" />
                  <span className={cn("truncate", rail && "sr-only")}>{i.label}</span>
                  {!!i.count && <CountBadge count={i.count} urgent={i.urgent} className={rail ? "absolute top-0.5 right-0.5" : "ml-auto"} />}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-auto border-t border-sidebar-border pt-2.5">
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={`Account menu: ${me?.full_name ?? ""}`}
              className={cn("flex h-11 w-full items-center gap-2.5 rounded-lg text-left hover:bg-sidebar-hover", rail ? "justify-center" : "px-1.5")}>
              <Avatar className="size-8"><AvatarFallback className="bg-sidebar-avatar text-xs font-semibold text-white">{initials(me?.full_name)}</AvatarFallback></Avatar>
              <span className={cn("min-w-0 flex-1 leading-tight", rail && "hidden")}>
                <span className="block truncate text-sm font-medium">{me?.full_name}</span>
                <span className="block truncate text-2xs text-sidebar-muted">{me?.teams?.map((t) => t.name).join(", ") || me?.email}</span>
              </span>
              {!rail && <ChevronDown className="size-4 shrink-0 text-sidebar-muted" aria-hidden />}
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-56">
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{me?.email}{me?.signed_in_user && <span className="block">Signed in: {me.signed_in_user.full_name}</span>}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <ThemeSubmenu />
              <DropdownMenuItem onSelect={() => setDark((d) => !d)}>{dark ? <Sun /> : <Moon />} {dark ? "Light" : "Dark"} mode</DropdownMenuItem>
              <DropdownMenuItem onSelect={signOut}><LogOut /> Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-12 items-center gap-2 border-b bg-card/95 px-4 backdrop-blur md:hidden">
          <LogoMark className="size-6" />
          <nav className="flex gap-1 overflow-x-auto">
            {groups.flatMap((g) => g.items).map((i) => (
              <Link key={i.href} href={i.href} className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs", isActive(i) && "bg-primary text-primary-foreground")}>
                {i.label}{!!i.count && <CountBadge count={i.count} urgent={i.urgent} />}
              </Link>
            ))}
          </nav>
        </header>
        {me?.signed_in_user && (
          // The picker is hidden on phones and on the icon rail, so say it here.
          <div className={cn("tone-action flex flex-wrap items-center justify-center gap-x-3 px-4 py-1.5 text-sm", !rail && "md:hidden")}>
            <span>Working as <b>{me.full_name}</b></span><BackToMe />
          </div>
        )}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
