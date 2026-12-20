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

/** Indian financial years, most recent first, e.g. "2026-27". */
export function financialYears(count = 4): string[] {
  const now = new Date();
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return Array.from({ length: count }, (_, i) => `${start - i}-${String(start - i + 1).slice(-2)}`);
}

export const STATUS_LABELS: Record<string, string> = {
  submitted: "In queue",
  in_progress: "In progress",
  delivered: "Delivered",
  closed: "Closed",
  cancelled: "Cancelled",
  draft: "Draft",
  not_required: "—",
  not_started: "Not started",
  pending: "Pending",
  returned: "Returned",
  approved: "Approved",
  estimate_pending: "Estimate to prepare",
  estimate_sent: "Estimate sent",
  estimate_approved: "Estimate approved",
  estimate_rejected: "Estimate rejected",
  not_requested: "Not invoiced",
  partially_paid: "Part paid",
  paid: "Paid",
  waived: "Waived",
  issued: "Unpaid",
  received: "Received",
  verified: "Verified",
  rejected: "Rejected",
  open: "Open",
  responded: "Responded",
  submitted_payment: "To verify",
};

export const label = (s: string | null | undefined) => (s ? (STATUS_LABELS[s] ?? s.replace(/_/g, " ")) : "—");

export const PAYMENT_MODE_LABELS: Record<string, string> = {
  bank_transfer: "Bank transfer", upi: "UPI", cheque: "Cheque", card: "Card", cash: "Cash",
};
export const modeLabel = (m: string) => PAYMENT_MODE_LABELS[m] ?? m;
