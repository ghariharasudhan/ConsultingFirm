"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardList,
  CreditCard,
  FileText,
  FolderOpen,
  LayoutGrid,
  MessageCircleQuestion,
  User,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

interface NavEntry {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ENTRIES: NavEntry[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
  { href: "/services", label: "Services", icon: ClipboardList },
  { href: "/my-requests", label: "My Requests", icon: FileText },
  { href: "/queries", label: "Queries", icon: MessageCircleQuestion },
  { href: "/payments", label: "Payments", icon: CreditCard },
  { href: "/documents", label: "Documents", icon: FolderOpen },
  { href: "/profile", label: "Profile", icon: User },
];

const itemClass =
  "flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-[13px] font-semibold transition-colors";

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-60 shrink-0 border-r border-slate-200 bg-white py-5">
      <nav className="flex flex-col gap-1 px-3">
        {NAV_ENTRIES.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                itemClass,
                active
                  ? "bg-[#0f3d5c] text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              )}
            >
              <Icon className="size-4.5 shrink-0" />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
