// Service catalogue for the Services page. Shaped so a real backend can
// swap in later without touching any component: every consumer reads this
// module's exports, never a literal array inline in a component. `icon` is a
// string key (not a component reference) precisely so this file stays plain,
// serializable data — see components/services/service-icon-map.ts for the
// UI-side lookup from key to actual icon.
export interface Service {
  id: string;
  serviceCode: string;
  serviceName: string;
  category: string; // matches a SERVICE_CATEGORIES id
  shortDescription: string;
  turnaroundTime: string;
  icon: ServiceIconKey;
  active: boolean;
}

export type ServiceIconKey =
  | "gst-registration"
  | "gst-filing"
  | "tax-return"
  | "tax-audit"
  | "statutory-audit"
  | "accounting"
  | "company-registration"
  | "llp-registration"
  | "roc-filing"
  | "tds-filing";

export const SERVICES: Service[] = [
  {
    id: "gst-registration",
    serviceCode: "GST-REG",
    serviceName: "GST Registration",
    category: "gst",
    shortDescription:
      "Register your business under GST and obtain your GSTIN with assistance from our tax professionals.",
    turnaroundTime: "3–7 working days",
    icon: "gst-registration",
    active: true,
  },
  {
    id: "gst-return-filing",
    serviceCode: "GST-RET",
    serviceName: "GST Return Filing",
    category: "gst",
    shortDescription:
      "Prepare and file periodic GST returns based on your business transactions and supporting records.",
    turnaroundTime: "2–3 working days",
    icon: "gst-filing",
    active: true,
  },
  {
    id: "income-tax-return-filing",
    serviceCode: "ITR-GEN",
    serviceName: "Income Tax Return Filing",
    category: "income-tax",
    shortDescription:
      "Preparation and filing of income tax returns for individuals and businesses.",
    turnaroundTime: "2–5 working days",
    icon: "tax-return",
    active: true,
  },
  {
    id: "tax-audit",
    serviceCode: "AUD-TAX",
    serviceName: "Tax Audit",
    category: "audit-assurance",
    shortDescription:
      "Professional review and preparation of tax audit requirements and supporting documentation.",
    turnaroundTime: "Based on scope",
    icon: "tax-audit",
    active: true,
  },
  {
    id: "statutory-audit",
    serviceCode: "AUD-STAT",
    serviceName: "Statutory Audit",
    category: "audit-assurance",
    shortDescription:
      "Statutory audit services including document review, audit procedures and final reporting.",
    turnaroundTime: "Based on scope",
    icon: "statutory-audit",
    active: true,
  },
  {
    id: "accounting-bookkeeping",
    serviceCode: "ACC-BOOK",
    serviceName: "Accounting & Bookkeeping",
    category: "accounting",
    shortDescription:
      "Periodic accounting and bookkeeping support including transaction recording and account reconciliation.",
    turnaroundTime: "Ongoing service",
    icon: "accounting",
    active: true,
  },
  {
    id: "private-limited-company-registration",
    serviceCode: "REG-PVT",
    serviceName: "Private Limited Company Registration",
    category: "registration",
    shortDescription:
      "Assistance with incorporation of a private limited company and required statutory registrations.",
    turnaroundTime: "7–10 working days",
    icon: "company-registration",
    active: true,
  },
  {
    id: "llp-registration",
    serviceCode: "REG-LLP",
    serviceName: "LLP Registration",
    category: "registration",
    shortDescription:
      "End-to-end assistance for Limited Liability Partnership registration and documentation.",
    turnaroundTime: "7–10 working days",
    icon: "llp-registration",
    active: true,
  },
  {
    id: "roc-annual-filing",
    serviceCode: "COMP-ROC",
    serviceName: "ROC Annual Filing",
    category: "corporate-compliance",
    shortDescription:
      "Preparation and filing of annual statutory forms and compliance documents with ROC.",
    turnaroundTime: "3–5 working days",
    icon: "roc-filing",
    active: true,
  },
  {
    id: "tds-return-filing",
    serviceCode: "ITR-TDS",
    serviceName: "TDS Return Filing",
    category: "income-tax",
    shortDescription:
      "Preparation and filing of periodic TDS returns along with validation of supporting information.",
    turnaroundTime: "2–3 working days",
    icon: "tds-filing",
    active: true,
  },
];
