"use client";

import { FileText, type LucideIcon, Paperclip } from "lucide-react";
import { cn } from "@/lib/utils";
import { fileUrl } from "@/lib/api";
import { fileSize, hoursLabel, PENDING_LABEL } from "@/lib/format";
import type { FileRef, Origin, PendingWith, Sla, Tone } from "@/lib/types";

export function ServiceIcon({ className }: { className?: string }) {
  return <FileText className={className} aria-hidden />;
}

const TONE_CLASS: Record<Tone, string> = {
  neutral: "tone-muted", muted: "tone-muted", info: "tone-info", action: "tone-action", success: "tone-success",
  danger: "tone-danger", violet: "tone-violet",
};

export function Chip({ tone = "neutral", children, className, dot }: {
  tone?: Tone; children: React.ReactNode; className?: string; dot?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-current/20",
      TONE_CLASS[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  );
}

/** Small square tag (status type, ticket kind). */
export function Tag({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={cn("rounded-md px-1.5 py-0.5 text-2xs font-semibold whitespace-nowrap", TONE_CLASS[tone])}>{children}</span>;
}

export const PENDING_TONE: Record<string, Tone> = {
  agent: "info", finance: "danger", customer: "danger", reviewer: "violet", third_party: "danger", none: "success",
};

export function PendingChip({ value, team }: { value: PendingWith | string; team?: string }) {
  const text = value === "agent" && team ? team : PENDING_LABEL[value] ?? value;
  return <Chip tone={PENDING_TONE[value] ?? "neutral"}>{text}</Chip>;
}

/** Who created the request: the customer, or an agent for them. In the portal the customer reads "You" or "Our agent". */
export function OriginChip({ origin, portal }: { origin: Origin; portal?: boolean }) {
  const staff = origin.by === "staff";
  return <Chip tone={staff ? "violet" : "neutral"}>{staff ? (portal ? "Our agent" : "Agent") : portal ? "You" : "Customer"}</Chip>;
}

/** "On time", "Late", "Paused · 3d left". Empty when there is no SLA. */
export function slaText(sla: Sla): string {
  if (sla.state === "none") return "";
  if (sla.stopped) return sla.state === "met" ? "On time" : "Late";
  return `${sla.paused ? "Paused · " : ""}${hoursLabel(sla.hours_left ?? null)}`;
}

export function SlaBadge({ sla }: { sla: Sla }) {
  if (sla.state === "none") return <span className="text-muted-foreground">—</span>;
  if (sla.stopped) return <Chip tone={sla.state === "met" ? "success" : "danger"}>{slaText(sla)}</Chip>;
  const tone: Tone = sla.paused ? "muted" : sla.state === "breached" ? "danger" : sla.state === "at_risk" ? "action" : "success";
  return <Chip tone={tone} dot className="tabular">{slaText(sla)}</Chip>;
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

export function FileLink({ file, type, className }: { file: FileRef; type?: string | null; className?: string }) {
  return (
    <a href={fileUrl(file.id)} target="_blank" rel="noreferrer"
      className={cn("inline-flex min-w-0 items-center gap-1.5 text-sm text-primary hover:underline", className)}>
      <Paperclip className="size-3.5 shrink-0" />
      <span className="truncate">{file.filename}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{fileSize(file.size)}</span>
      {type && <Tag tone="info">{type}</Tag>}
    </a>
  );
}
