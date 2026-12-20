# Final Screen List: Service Request & Work Management Platform

Baseline: `chatgpt-requrirements.md` (lifecycle, roles, screen inventory), extended with the
versioned catalog, recurrence and document extraction/validation from `requirements.md`.

Phases: **P1** = MVP, **P2** = extraction/validation, exports, recurrence, deeper reporting,
**P3** = cross-document computation and generated reports.

Core object: **Service Request**. Every screen below either creates, works, or reports on one.

## A. Common (all roles)

| # | Screen | Notes | Phase |
|---|---|---|---|
| A1 | Login / SSO, password reset, MFA | | P1 |
| A2 | Notification Centre | In-app list, mark read, deep link to request | P1 |
| A3 | My Profile & Preferences | Notification channels, contact details | P1 |

## B. Customer Portal

| # | Screen | Notes | Phase |
|---|---|---|---|
| B1 | Customer Dashboard | Active requests, action required from me, pending payments, completed services | P1 |
| B2 | Service Catalogue | Browse and search by category, fee and timeline | P1 |
| B3 | Service Detail | Description, documents required, process, timeline, fees, eligibility | P1 |
| B4 | Create Service Request | Wizard: details, service-specific fields, checklist upload, review, submit | P1 |
| B5 | My Service Requests | List with customer-facing status and filters | P1 |
| B6 | Service Request Details | Tabbed: timeline, documents, queries, estimate, invoices, deliverables | P1 |
| B7 | Queries / Clarifications | Open queries; reply with text, files, or both | P1 |
| B8 | Documents | Per-request checklist, upload, replace (new version), version history | P1 |
| B9 | Estimates / Approvals | View quotation, approve, reject with reason, see revisions | P1 |
| B10 | Invoices & Payments | Invoices, payment status, upload payment proof (gateway later) | P1 |
| B11 | Deliverables | Download final documents and certificates | P1 |
| B12 | Organisation & Users | Company profile, invite co-users, KYC documents on file | P1 |

## C. Audit / Service Team

| # | Screen | Notes | Phase |
|---|---|---|---|
| C1 | My Dashboard | My work, common queue, pending customer response, due today, overdue, pending review | P1 |
| C2 | Common Queue | Team's unassigned requests, **Allocate to Me** | P1 |
| C3 | My Work | Assigned requests with status, SLA due, query count, payment | P1 |
| C4 | **Service Request Workspace** | Central screen. Tabs: Overview, Customer, Documents, Workflow, Queries, Internal Notes, Commercials, Payment, Delivery, Activity History | P1 |
| C5 | Document Review | Verify / reject with note, request additional document, version compare | P1 |
| C6 | Queries | Raise, follow up, close; set due date (tab of C4) | P1 |
| C7 | Internal Notes | Internal only, never visible to customer (tab of C4) | P1 |
| C8 | Work / Workflow Processing | Complete current step, move to permitted next step, completion comments | P1 |
| C9 | Review / Approval | Submit for review; reviewer comments, return for correction, resubmit, approve; segregation of duties | P1 |
| C10 | Delivery | Upload deliverables, complete delivery, comments; payment-gated where configured | P1 |
| C11 | Extraction & Validation Findings | Extracted fields and pass/warn/fail indicators (panel in C5) | P2 |
| C12 | Computation & Findings | Run processors, cross-document findings | P3 |
| C13 | Report Generation & Issue | Generate, review and issue reports | P3 |

## D. Commercial / Finance

| # | Screen | Notes | Phase |
|---|---|---|---|
| D1 | Finance Dashboard | Estimates pending, invoices raised, payments awaiting verification, overdue | P1 |
| D2 | Estimate / Quotation | Create, revise, submit, approval history, authorised override | P1 |
| D3 | Invoices | List and create; multiple per request; tax, due date | P1 |
| D4 | Payment Tracking | Record, verify proof, partial payment, waive, refund | P1 |
| D5 | Accounts Receivable & Ageing | By customer, ageing buckets | P1 |
| D6 | Accounting Export | CSV/API to Tally, Zoho Books, QuickBooks | P2 |
| D7 | Recurring Billing Schedule | Upcoming auto-generated cycles | P2 |

## E. Team Lead

| # | Screen | Notes | Phase |
|---|---|---|---|
| E1 | Team Dashboard | Unallocated, workload per member, status split, SLA approaching/breached, aging | P1 |
| E2 | Team Work Queue | All team requests, filter by status and assignee | P1 |
| E3 | Work Allocation | Assign, reassign, bulk reassign | P1 |
| E4 | Escalations | SLA breaches, stuck requests | P2 |

## F. Management

| # | Screen | Notes | Phase |
|---|---|---|---|
| F1 | Management Dashboard | Received/completed/pending, by service and team, SLA compliance, revenue, outstanding | P1 |
| F2 | Operational Reports | Turnaround, aging, query turnaround, workload; export | P2 |
| F3 | Revenue & Customer Reports | By service, customer trends | P2 |

## G. Administration

| # | Screen | Notes | Phase |
|---|---|---|---|
| G1 | Service Category Master | | P1 |
| G2 | Service Master | List, create, activate/deactivate, **version history** | P1 |
| G3 | Service Workflow Configuration | Steps, order, dependencies, review required | P1 |
| G4 | Service Document Configuration | Checklist, mandatory/optional, cardinality | P1 |
| G5 | Commercial / Payment Configuration | Pricing method, estimate approval yes/no, payment stage, invoice point, delivery gated on payment | P1 |
| G6 | SLA Configuration | Turnaround; pause rules (customer query, approval, payment, external authority) | P1 |
| G7 | Team Master | Teams, service-to-team mapping | P1 |
| G8 | User & Role Management | Users, roles, team membership, permissions | P1 |
| G9 | Status Master & Customer-Status Mapping | Statuses per dimension (request, workflow step, query, commercial, payment, assignment) and the simple customer-facing label | P1 |
| G10 | Notification Configuration | Event, channel, recipients, templates | P1 |
| G11 | Catalog Import | CSV import of the 228-service master, with preview and error report | P1 |
| G12 | Customer Master | Customers/organisations, merge, deactivate | P1 |
| G13 | Audit Log Viewer | Login, document access, status, financial actions; read-only, exportable | P1 |
| G14 | Document Type Catalog | Reusable types, extractor binding, validation rules | P2 |
| G15 | Recurrence Configuration | Recurrence rules per service | P2 |
| G16 | Check Rules / Processors / Report Templates | Registration and parameters | P3 |

## Totals

- **P1:** about 50 screens (full lifecycle, admin, dashboards).
- **P2:** about 8 (extraction findings, exports, recurrence, reports, escalations).
- **P3:** 3 (computation, report generation, rule and processor registration).

## Notes

- **Real routes are fewer.** C4 is one workspace with tabs, so C6 to C10 are tab-level views of
  the same route; C11 lives inside C5. That is about 35 routes.
- **Customer-facing status.** B6 shows the mapped status (e.g. "Pending Information from You"),
  never the internal status dimensions.
- **Internal vs customer visibility.** C6 (customer-visible queries) and C7 (internal notes)
  must be visibly and technically separate.

## Open decisions

1. **Multi-tenancy.** A single firm is assumed. Multiple firms would add a tenant switcher and a
   super-admin area.
2. **Payment gateway.** Deferred; B10 and D4 use manual proof upload in P1.
3. **Customer type.** Individuals and organisations are both assumed (B12 covers organisation
   users); confirm.
4. **Team naming.** "Audit Team" vs "Service Team" in the UI labels.
