// Shapes returned by the backend (app/services/views.py and endpoints).

export type Tone = "neutral" | "info" | "action" | "success" | "muted" | "danger";

export interface Me {
  id: string;
  email: string;
  full_name: string;
  kind: "staff" | "customer";
  roles: string[];
  firm_name: string;
  teams?: { id: string; name: string; is_lead: boolean }[];
  organisations?: { id: string; name: string; is_admin: boolean }[];
}

export interface Category {
  id: string;
  code: string;
  name: string;
  icon: string | null;
}

export interface ServiceCard {
  id: string;
  code: string;
  slug: string;
  name: string;
  icon: string | null;
  category: string;
  category_code: string;
  summary: string;
  timeline: string | null;
  turnaround_days: number;
  fee_text: string | null;
  base_fee: string | null;
  requires_estimate: boolean;
}

export interface ServiceDetail extends ServiceCard {
  description: string;
  eligibility: string | null;
  needs_financial_year: boolean;
  payment_stage: string;
  documents: { name: string; description: string | null; mandatory: boolean; cardinality: string }[];
  steps: { name: string }[];
}

export interface FileRef {
  id: string;
  filename: string;
  size: number;
  content_type: string;
  url: string;
}

export interface DocFile extends FileRef {
  version: number;
  uploaded_at: string;
  uploaded_by: string | null;
  is_current: boolean;
}

export interface RequestDoc {
  id: string;
  name: string;
  description: string | null;
  mandatory: boolean;
  cardinality: "single" | "multiple";
  source: "checklist" | "requested";
  status: "pending" | "received" | "verified" | "rejected";
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  files: DocFile[];
}

export interface QueryMsg {
  id: string;
  body: string;
  created_at: string;
  author: string;
  from_customer: boolean;
  attachments: FileRef[];
}

export interface QueryThread {
  id: string;
  number: string;
  subject: string;
  status: "open" | "responded" | "closed";
  due_date: string | null;
  created_at: string;
  closed_at: string | null;
  raised_by: string;
  messages: QueryMsg[];
}

export interface Estimate {
  id: string;
  revision: number;
  amount: string;
  discount: string;
  tax_rate: string;
  tax_amount: string;
  total: string;
  scope_notes: string | null;
  status: "draft" | "sent" | "approved" | "rejected" | "superseded";
  sent_at: string | null;
  decided_at: string | null;
  rejection_reason: string | null;
  created_at: string;
}

export interface PaymentRec {
  id: string;
  amount: string;
  paid_on: string;
  mode: string;
  reference: string | null;
  status: "submitted" | "verified" | "rejected";
  note: string | null;
  proof: FileRef | null;
}

export interface Invoice {
  id: string;
  number: string;
  request_id: string;
  request_number?: string;
  customer?: string;
  description: string;
  invoice_date: string;
  due_date: string;
  base_amount: string;
  tax_rate: string;
  cgst: string;
  sgst: string;
  igst: string;
  total: string;
  amount_paid: string;
  outstanding: string;
  status: "issued" | "partially_paid" | "paid" | "waived" | "cancelled";
  trigger: string;
  overdue: boolean;
  payments: PaymentRec[];
}

export interface Deliverable {
  id: string;
  title: string;
  created_at: string;
  file: FileRef;
}

export interface TimelineItem {
  id: string;
  action: string;
  summary: string;
  at: string;
  actor: string;
}

export interface CustomerRequestRow {
  id: string;
  number: string;
  service: string;
  service_slug: string;
  category: string;
  icon: string | null;
  financial_year: string | null;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
  delivered_at: string | null;
  status: string;
  tone: Tone;
  action_needed: boolean;
  next_action: string | null;
  is_open: boolean;
  raw_status: string;
}

export interface CustomerRequestDetail extends CustomerRequestRow {
  row_version: number;
  description: string | null;
  period: string | null;
  priority: string;
  organisation: string;
  service_info: { timeline: string | null; turnaround_days: number; fee_text: string | null; requires_estimate: boolean };
  progress: { label: string; done: boolean; current?: boolean; at?: string | null }[];
  documents: RequestDoc[];
  queries: QueryThread[];
  estimates: Estimate[];
  invoices: Invoice[];
  deliverables: Deliverable[];
  timeline: TimelineItem[];
}

export interface Sla {
  due_at: string | null;
  state: "none" | "on_track" | "at_risk" | "breached";
  hours_left: number | null;
  paused: boolean;
}

export interface StaffRow {
  id: string;
  number: string;
  customer: string;
  org_id: string;
  service: string;
  service_code: string;
  category: string;
  team: string;
  team_id: string;
  priority: "normal" | "urgent";
  financial_year: string | null;
  status: string;
  review_status: string;
  commercial_status: string;
  payment_status: string;
  assignee: string | null;
  assignee_id: string | null;
  current_step: string | null;
  submitted_at: string | null;
  updated_at: string;
  sla: Sla;
  open_queries: number;
  docs_pending: number;
  row_version: number;
  is_own_work?: boolean;
  estimate?: Estimate | null;
}

export interface Step {
  id: string;
  name: string;
  status: "todo" | "in_progress" | "done";
  sla_days: number;
  started_at: string | null;
  completed_at: string | null;
  completed_by: string | null;
  comment: string | null;
}

export interface StaffRequestDetail extends StaffRow {
  description: string | null;
  period: string | null;
  customer_info: {
    name: string;
    kind: string;
    pan: string | null;
    gstin: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    contact: string;
    contact_email: string;
  };
  config: {
    requires_estimate: boolean;
    requires_review: boolean;
    payment_stage: string;
    delivery_requires_payment: boolean;
    turnaround_days: number;
    base_fee: string | null;
    tax_rate: string;
    version: number;
  };
  steps: Step[];
  work_gate: string | null;
  delivery_blockers: string[];
  prepared_by: string | null;
  reviewer: string | null;
  can_review: boolean;
  reviews: { id: string; action: string; comment: string | null; by: string; at: string }[];
  documents: RequestDoc[];
  queries: QueryThread[];
  notes: { id: string; body: string; author: string; at: string }[];
  estimates: Estimate[];
  invoices: Invoice[];
  deliverables: Deliverable[];
  timeline: TimelineItem[];
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  at: string;
}
