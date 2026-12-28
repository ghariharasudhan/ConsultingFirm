// Shapes returned by the backend (app/services/views.py and the endpoints).

export type Tone = "neutral" | "info" | "action" | "success" | "muted" | "danger" | "violet";

export interface Me {
  id: string;
  email: string;
  full_name: string;
  kind: "staff" | "customer";
  firm_name: string;
  permissions?: string[];
  can_work_as?: boolean;
  signed_in_user?: { id: string; full_name: string } | null; // set while an administrator works as this person
  teams?: { id: string; name: string; is_lead: boolean }[];
  customer?: { id: string; number: string; name: string } | null;
}

// ---- catalog
export interface Category { id: string; name: string; count: number }

export interface Timeline { min_days: number | null; max_days: number | null; working_days: boolean; condition: string | null }

/** A row of the document type master, e.g. PAN_CARD. */
export interface DocType { code: string; name: string }

export interface ServiceDocument { id: string; name: string; explanation: string | null; required: boolean; types: DocType[] }

export interface Fee {
  kind: "professional" | "government" | "late_fee" | "requirement";
  label: string; amount_min: string | null; amount_max: string | null; unit: string | null; note: string | null;
}

export interface ServiceCard {
  id: string;
  slug: string;
  name: string;
  summary: string;
  timeline: Timeline;
  category: { id: string; name: string };
}

export interface ServiceField { id: string; label: string; kind: "text" | "choice"; options: string[]; required: boolean }

export interface ServiceDetail extends ServiceCard {
  description: string | null;
  payment_text: string | null;
  fields: ServiceField[];
  documents: ServiceDocument[];
  steps: string[];
  fees: Fee[];
  eligibility: string[];
  deadlines: string[];
  details: string[];
}

// ---- shared
export interface FileRef { id: string; filename: string; size: number; content_type: string; uploaded_at: string }

export interface Answer { label: string; value: string }

export interface Payment {
  id: string;
  stage: "estimate" | "advance" | "pre_delivery" | "final";
  amount: string;
  note: string | null;
  state: "requested" | "reported" | "confirmed";
  requested_at: string;
  mode: string | null;
  mode_label: string | null;
  reference: string | null;
  paid_on: string | null;
  proof_file_id: string | null;
  reported_at: string | null;
  confirmed_at: string | null;
  returned_note: string | null;
}

export interface Sla {
  state: "none" | "on_track" | "at_risk" | "breached" | "met" | "missed";
  due_at?: string;
  hours_left?: number;
  paused?: boolean;
  stopped?: boolean;
}

export interface TicketMessage { id: string; author: string; author_id?: string; side: "customer" | "staff"; body: string; file: FileRef | null; created_at: string }

export interface RequestDocument {
  id: string;
  name: string;
  explanation: string | null;
  types: DocType[];
  required: boolean;
  review_state: "pending" | "reviewed" | "issue";
  reviewed_by?: string | null;
  reviewed_at: string | null;
  files: (FileRef & { document_type: string | null })[];
}

/** Who created a request. `source` is how it reached us when staff created it; `name` is only sent to staff. */
export interface Origin { by: "customer" | "staff"; source: string | null; name?: string | null }

// ---- customer portal
export interface CustomerRow {
  id: string;
  number: string;
  service_name: string;
  status: { code: string; label: string };
  closed: boolean;
  origin: Origin;
  submitted_at: string;
  updated_at: string;
  payment_due: string | null;
  estimate_due: string | null;
  questions: number;
}

export interface CustomerTicket {
  id: string;
  number: string;
  subject: string;
  state: string;
  needs_reply: boolean;
  created_at: string;
  updated_at: string;
  messages: TicketMessage[];
}

export interface CustomerRequest {
  id: string;
  number: string;
  service_name: string;
  status: { code: string; label: string };
  waiting_on_you: boolean;
  origin: Origin;
  path: { code: string; label: string }[];
  answers: Answer[];
  urgency: string | null;
  note: string | null;
  submitted_at: string;
  delivered_at: string | null;
  delivery_message: string | null;
  closed_at: string | null;
  can_upload: boolean;
  documents: RequestDocument[];
  payments: Payment[];
  current_payment_id: string | null;
  deliverables: (FileRef & { doc_type: string })[];
  tickets: CustomerTicket[];
  timeline: { at: string; summary: string; by: string }[];
}

export interface CustomerPayment extends Payment { request: { id: string; number: string; service_name: string } }

// ---- staff workspace
export type PendingWith = "agent" | "finance" | "customer" | "reviewer" | "third_party" | "none";

export interface StaffRow {
  id: string;
  number: string;
  service_name: string;
  customer: string;
  status: { code: string; name: string; kind: string };
  pending_with: PendingWith;
  team: string;
  assignee: string | null;
  assignee_id: string | null;
  submitted_at: string;
  updated_at: string;
  sla: Sla;
  open_tickets: number;
  origin: Origin;
}

export interface WorkItemFile extends FileRef { link_id: string; doc_type: string; delivered: boolean; uploaded_by: string | null }

export interface WorkItem {
  id: string;
  name: string;
  sort: number;
  checklist: { label: string; done: boolean }[];
  state: "open" | "complete" | "review" | "changes" | "approved";
  remarks: string | null;
  completed_by: string | null;
  completed_at: string | null;
  files: WorkItemFile[];
}

export interface StaffTicket {
  id: string;
  number: string;
  subject: string;
  kind: "external" | "internal";
  state: "pending_agent" | "pending_customer" | "pending_reviewer" | "closed";
  waiting_for_customer: boolean;
  document_id: string | null;
  work_item_id: string | null;
  link: string | null;
  created_at: string;
  updated_at: string;
  messages: TicketMessage[];
}

export interface StaffRequest {
  id: string;
  number: string;
  service_name: string;
  service_id: string;
  status: { code: string; name: string; kind: string; customer_label: string };
  pending_with: PendingWith;
  path: { code: string; name: string }[];
  team: { id: string; name: string };
  assignee: { id: string; name: string } | null;
  origin: Origin;
  customer: { id: string; number: string; name: string; kind: string; email: string; phone: string | null; pan: string | null; gstin: string | null };
  answers: Answer[];
  urgency: string | null;
  note: string | null;
  submitted_at: string;
  delivered_at: string | null;
  delivery_message: string | null;
  closed_at: string | null;
  sla: Sla;
  uses: { estimate: boolean; advance: boolean; review: boolean; pre_delivery: boolean; final: boolean };
  documents: RequestDocument[];
  payments: Payment[];
  current_payment_id: string | null;
  work_items: WorkItem[];
  tickets: StaffTicket[];
  history: { at: string; summary: string; by: string }[];
  me: { is_agent: boolean; is_lead: boolean; in_team: boolean; finance: boolean; reviewer: boolean };
  team_members: { id: string; name: string }[];
  /** Who can review this request: never its own agent. */
  reviewers: string[];
  agent_moves: { code: string; name: string; pending_with: string; pauses_sla: boolean }[];
  doc_types: string[];
}

// ---- customers, for staff
export interface StaffCustomerRow {
  id: string; number: string; name: string; kind: string; email: string; phone: string | null; pan: string | null; gstin: string | null;
  city: string | null; state: string | null; requests: number; active_requests: number;
}

export interface StaffCustomer extends Omit<StaffCustomerRow, "requests" | "active_requests"> {
  business_type: string | null;
  created_at: string;
  contact_name: string | null;
  login: { email: string; has_password: boolean; last_login_at: string | null } | null;
  can_edit: boolean;
  requests: StaffRow[];
  updates: { id: string; source: string; note: string | null; changes: { label: string; from: string | null; to: string | null }[]; by: string; at: string }[];
}

// ---- approvals
export interface RegistrationRow {
  id: string;
  number: string;
  state: "pending" | "approved" | "rejected";
  full_name: string;
  email: string;
  customer_kind: string;
  business_name: string | null;
  service_name: string;
  created_at: string;
  decided_at: string | null;
}

export interface RegistrationDetail extends RegistrationRow {
  phone: string;
  business_type: string | null;
  pan: string | null;
  gstin: string | null;
  city: string | null;
  state_name: string | null;
  answers: Answer[];
  urgency: string | null;
  note: string | null;
  documents: (FileRef & { name: string; document_type: string | null })[];
  decided_by: string | null;
  reject_reason: string | null;
  request: { id: string; number: string } | null;
  email_has_account: boolean;
}

// ---- admin
export interface Team { id: string; name: string; description: string | null; is_active: boolean; members: number; categories: { name: string; services: number }[] }
export interface Role { id: string; name: string; description: string | null; permissions: string[]; is_system: boolean; users: number }
export interface StaffUser {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  has_password: boolean;
  last_login_at: string | null;
  roles: { id: string; name: string }[];
  teams: { team_id: string; name: string; is_lead: boolean }[];
}
export interface AdminCategory {
  id: string; name: string; sort: number; services: number;
  teams: { team_id: string; name: string; services: number }[];
}
export interface AdminServiceRow {
  id: string; name: string; slug: string; category: string; team: string; deployed: boolean; turnaround_days: number;
  timeline: Timeline; priced: boolean;
  uses: StaffRequest["uses"];
}
export interface AdminService extends Omit<ServiceDetail, "steps"> {
  category_id: string;
  team_id: string;
  turnaround_days: number;
  deployed: boolean;
  sort: number;
  uses_estimate: boolean;
  uses_advance: boolean;
  uses_review: boolean;
  uses_pre_delivery: boolean;
  uses_final: boolean;
  steps: { name: string; checklist: string[] }[];
}
export interface DocumentTypeRow extends DocType { id: string; description: string | null; is_active: boolean; used: number }
export interface StatusRow {
  code: string;
  name: string;
  kind: "system" | "agent";
  sort: number;
  pending_with: string | null;
  queue: "service_team" | "finance" | "review" | null;
  pauses_sla: boolean;
  customer_label: string;
  is_active: boolean;
  required: boolean;
  open_requests: number;
}
