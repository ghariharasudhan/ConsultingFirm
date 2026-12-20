import { HelpCircle, Menu } from "lucide-react";

import { LogoMark } from "@/components/shell/logo-mark";
import { NotificationsBell } from "@/components/shell/notifications-bell";
import { ProfileMenu } from "@/components/shell/profile-menu";

const CUSTOMER_NAME = "ABC Enterprises";

export function AppHeader() {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-5">
      <div className="flex items-center gap-4">
        <button
          type="button"
          aria-label="Toggle menu"
          className="rounded-lg p-2 text-slate-800 hover:bg-slate-100"
        >
          <Menu className="size-6" />
        </button>
        <div className="flex items-center gap-3">
          <LogoMark />
          <div className="flex flex-col leading-tight">
            <span className="text-lg font-bold tracking-tight text-[#0f3d5c]">Kanakkupillai</span>
            <span className="hidden text-[11px] font-medium text-slate-500 sm:block">Client Portal</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Help"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
        >
          <HelpCircle className="size-5" />
        </button>
        <NotificationsBell />
        <div className="ml-2 flex items-center gap-3 border-l border-slate-200 pl-3">
          <span className="hidden text-sm font-semibold text-slate-800 sm:inline">{CUSTOMER_NAME}</span>
          <ProfileMenu />
        </div>
      </div>
    </header>
  );
}
