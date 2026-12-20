// Category list is deliberately separate from the services themselves —
// adding a new category (or renaming a label) never requires touching
// service records, and this same shape is what a future `/api/categories`
// endpoint would return.
export interface ServiceCategory {
  id: string;
  label: string;
}

export const ALL_SERVICES_CATEGORY_ID = "all";

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  { id: ALL_SERVICES_CATEGORY_ID, label: "All Services" },
  { id: "gst", label: "GST" },
  { id: "income-tax", label: "Income Tax" },
  { id: "accounting", label: "Accounting" },
  { id: "audit-assurance", label: "Audit & Assurance" },
  { id: "registration", label: "Registration" },
  { id: "corporate-compliance", label: "Corporate Compliance" },
];
