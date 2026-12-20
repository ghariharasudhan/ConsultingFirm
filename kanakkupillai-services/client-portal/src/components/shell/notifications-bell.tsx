"use client";

import * as React from "react";
import { Bell } from "lucide-react";

import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// Sample data — no notifications backend exists yet for this prototype.
const SAMPLE_NOTIFICATIONS = [
  {
    id: "n1",
    title: "Query raised on GST Return Filing",
    body: "Our team needs a clarification on your March GSTR-3B filing.",
    age: "2 hrs",
    unread: true,
  },
  {
    id: "n2",
    title: "Documents received",
    body: "We've received your uploaded PAN and incorporation documents.",
    age: "1 day",
    unread: true,
  },
  {
    id: "n3",
    title: "Payment confirmed",
    body: "Payment for Private Limited Company Registration is confirmed.",
    age: "3 days",
    unread: false,
  },
];

export function NotificationsBell() {
  const [open, setOpen] = React.useState(false);
  const unread = SAMPLE_NOTIFICATIONS.filter((n) => n.unread).length;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={unread > 0 ? `Notifications (${unread} unread)` : "Notifications"}
          className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
        >
          <Bell className="size-5" />
          {unread > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-[#1a6fc4] px-1 text-[10px] font-bold text-white">
              {unread}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <span className="text-sm font-bold text-slate-800">Notifications</span>
        </div>
        <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
          {SAMPLE_NOTIFICATIONS.map((n) => (
            <li key={n.id} className={cn("flex items-start gap-3 px-4 py-3", n.unread && "bg-blue-50/40")}>
              <span
                className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.unread ? "bg-[#1a6fc4]" : "bg-transparent")}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-800">{n.title}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{n.body}</span>
                <span className="mt-1 block text-[11px] font-medium text-slate-400">{n.age} ago</span>
              </span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
