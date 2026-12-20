"use client";

import { LogOut, User } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const CUSTOMER_NAME = "ABC Enterprises";
const CUSTOMER_EMAIL = "accounts@abcenterprises.example";

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function ProfileMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Profile menu"
        className="flex size-9 items-center justify-center rounded-full bg-[#1a6fc4] text-sm font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-[#1a6fc4] focus-visible:ring-offset-2"
      >
        {initials(CUSTOMER_NAME)}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-56">
        <div className="px-2.5 py-2">
          <p className="text-sm font-semibold text-slate-900">{CUSTOMER_NAME}</p>
          <p className="truncate text-xs text-slate-500">{CUSTOMER_EMAIL}</p>
        </div>
        <div className="my-1 border-t border-slate-100" />
        <DropdownMenuItem>
          <User className="size-4" />
          Profile
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive">
          <LogOut className="size-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
