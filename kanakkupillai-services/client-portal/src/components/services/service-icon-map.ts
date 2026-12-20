import {
  Banknote,
  Building2,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  Landmark,
  ReceiptText,
  ScrollText,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { ServiceIconKey } from "@/lib/data/services";

// UI-side lookup from the plain string key stored in service data to an
// actual icon component — keeps lib/data/services.ts free of framework
// imports so it stays a drop-in shape for a future API response.
export const SERVICE_ICON_MAP: Record<ServiceIconKey, LucideIcon> = {
  "gst-registration": Landmark,
  "gst-filing": FileSpreadsheet,
  "tax-return": ReceiptText,
  "tax-audit": ClipboardCheck,
  "statutory-audit": ShieldCheck,
  accounting: Banknote,
  "company-registration": Building2,
  "llp-registration": Users,
  "roc-filing": ScrollText,
  "tds-filing": FileCheck2,
};
