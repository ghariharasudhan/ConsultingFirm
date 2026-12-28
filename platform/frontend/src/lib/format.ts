import type { Timeline } from "@/lib/types";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const inr0 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export function money(v: string | number | null | undefined, whole = false): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = typeof v === "number" ? v : Number(v);
  return (whole || Number.isInteger(n) ? inr0 : inr).format(n);
}

export function date(v: string | null | undefined): string {
  if (!v) return "—";
  return new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function shortDate(v: string | null | undefined): string {
  if (!v) return "—";
  return new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function dateTime(v: string | null | undefined): string {
  if (!v) return "—";
  return new Date(v).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function relative(v: string | null | undefined): string {
  if (!v) return "—";
  const diff = (Date.now() - new Date(v).getTime()) / 1000;
  const abs = Math.abs(diff);
  const fmt = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (abs < 60) return "just now";
  if (abs < 3600) return fmt.format(-Math.round(diff / 60), "minute");
  if (abs < 86400) return fmt.format(-Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return fmt.format(-Math.round(diff / 86400), "day");
  return date(v);
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function hoursLabel(h: number | null): string {
  if (h === null) return "";
  const abs = Math.abs(h);
  const text = abs < 24 ? `${Math.round(abs)}h` : `${Math.round(abs / 24)}d`;
  return h < 0 ? `${text} over` : `${text} left`;
}

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/** "7–10 working days". Null when the service has no fixed number of days (the condition says why). */
export function timelineDays(t: Timeline): string | null {
  const { min_days: a, max_days: b } = t;
  if (a === null && b === null) return null;
  if (b === 0) return "Instant";
  const n = a !== null && b !== null ? (a === b ? `${a}` : `${a}–${b}`) : a !== null ? `${a}+` : `Up to ${b}`;
  return `${n} ${t.working_days ? "working " : ""}day${n === "1" ? "" : "s"}`;
}

export const PENDING_LABEL: Record<string, string> = {
  agent: "Agent", finance: "Finance", customer: "Customer", reviewer: "Reviewer", third_party: "Third party", none: "Closed",
};

export const PAY_MODES = [["bank_transfer", "Bank transfer (UTR)"], ["upi", "UPI"], ["cheque", "Cheque"]];

export const STAGE_LABEL: Record<string, string> = {
  estimate: "Estimate", advance: "Advance", pre_delivery: "Before delivery", final: "Final",
};

export const BUSINESS_TYPES = ["Proprietorship", "Partnership", "LLP", "Private limited", "Public limited", "Other"];

/** How information or a document reached us outside the portal. */
export const SOURCES: [string, string][] = [["phone", "Phone call"], ["whatsapp", "WhatsApp"], ["email", "Email"], ["in_person", "In person"], ["other", "Other"]];

export const KIND_LABEL: Record<string, string> = { business: "Business", individual: "Individual", trust: "Trust" };
