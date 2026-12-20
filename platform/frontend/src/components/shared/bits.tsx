"use client";

import {
  BadgeCheck, Book, BookOpen, Building, Building2, CalendarCheck, Factory, FileCheck, FileSpreadsheet, FileText,
  Landmark, type LucideIcon, MailWarning, Percent, Plane, Receipt, ShieldCheck, Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { hoursLabel, label } from "@/lib/format";
import type { Sla, Tone } from "@/lib/types";

const ICONS: Record<string, LucideIcon> = {
  receipt: Receipt, "file-spreadsheet": FileSpreadsheet, plane: Plane, "calendar-check": CalendarCheck,
  "mail-warning": MailWarning, landmark: Landmark, percent: Percent, "shield-check": ShieldCheck,
  "book-open": BookOpen, building: Building, users: Users, factory: Factory, "file-check": FileCheck,
  badge: BadgeCheck, book: Book, office: Building2,
};

export function ServiceIcon({ name, className }: { name: string | null | undefined; className?: string }) {
  const Icon = (name && ICONS[name]) || FileText;
  return <Icon className={className} aria-hidden />;
}

const TONE_CLASS: Record<Tone, string> = {
  neutral: "tone-muted", muted: "tone-muted", info: "tone-info", action: "tone-action", success: "tone-success",
  danger: "tone-danger",
};

export function Chip({ tone = "neutral", children, className, dot }: {
  tone?: Tone | "violet"; children: React.ReactNode; className?: string; dot?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
      tone === "violet" ? "tone-violet" : TONE_CLASS[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  );
}

const STATUS_TONE: Record<string, Tone | "violet"> = {
  submitted: "info", in_progress: "info", delivered: "success", closed: "muted", cancelled: "muted", draft: "muted",
  pending: "violet", returned: "danger", approved: "success", not_started: "muted",
  estimate_pending: "action", estimate_sent: "violet", estimate_approved: "success", estimate_rejected: "danger",
  not_requested: "muted", partially_paid: "action", paid: "success", waived: "muted", issued: "action",
  received: "info", verified: "success", rejected: "danger", open: "action", responded: "info",
};

/** Internal status chip for the staff workspace. */
export function StatusChip({ value, className }: { value: string | null | undefined; className?: string }) {
  if (!value || value === "not_required") return <span className="text-muted-foreground">—</span>;
  return <Chip tone={STATUS_TONE[value] ?? "neutral"} className={className}>{label(value)}</Chip>;
}

export function SlaBadge({ sla, compact }: { sla: Sla; compact?: boolean }) {
  if (sla.state === "none") return <span className="text-muted-foreground">—</span>;
  const tone: Tone = sla.state === "breached" ? "danger" : sla.state === "at_risk" ? "action" : "success";
  return (
    <Chip tone={tone} dot className="tabular">
      {sla.paused ? "Paused · " : ""}
      {compact ? hoursLabel(sla.hours_left) : `${hoursLabel(sla.hours_left)}`}
    </Chip>
  );
}

export function Empty({ icon: Icon, title, children, className }: {
  icon?: LucideIcon; title: string; children?: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center", className)}>
      {Icon && <Icon className="size-8 text-muted-foreground/60" />}
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <path d="M9 21.5 14 11l3.2 6.4L19.5 13 23 21.5" fill="none" stroke="var(--marigold)" strokeWidth="2.4"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Stat({ label: l, value, hint, tone, onClick, active }: {
  label: string; value: React.ReactNode; hint?: string; tone?: Tone; onClick?: () => void; active?: boolean;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp onClick={onClick} className={cn("rounded-lg border bg-card p-3 text-left transition-colors",
      onClick && "hover:border-primary/40 hover:bg-accent/40", active && "border-primary ring-1 ring-primary/30")}>
      <div className="text-xs font-medium text-muted-foreground">{l}</div>
      <div className={cn("mt-1 text-2xl font-semibold tabular",
        tone === "danger" && "text-[var(--tone-danger-fg)]", tone === "action" && "text-[var(--tone-action-fg)]")}>
        {value}
      </div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
    </Comp>
  );
}
