# Requirements: Service-Delivery & Accounting Platform

Base document for software development. Derived from `approach.md` (architecture) and
`kanakkupillai-services/kanakkupillai-services-master.csv` (the 228-service seed catalog).
Where a requirement traces to a specific approach.md section, it is noted as `[§N]`.

## 1. Purpose and scope

Build a platform that lets the firm sell, deliver and bill any of its offered professional
services (company registration, licences, tax/GST filings, IP, compliance, audits, legal
drafting, etc.) **without a code change per service**. The catalog of services is data; the
delivery engine is generic. [§1–§2]

In scope: service catalog management, client engagement workflow, document intake (with
optional automated extraction/validation and cross-document checks), billing/invoicing, and
generated client-facing reports.

Out of scope (see §9 of this document): full ERP/GST-return filing, payroll processing, a
public client-facing marketing site, e-signature infrastructure (assume integration, not
build), and a general-purpose BPMN workflow designer. [§10]

## 2. Definitions

| Term | Meaning |
|---|---|
| Service | One offering in the catalog, e.g. "Private Limited Company Registration" |
| Engagement | One instance of a client buying one version of one service |
| Checklist item | One document a client must supply for an engagement |
| Task | One step of the delivery process, cloned onto an engagement |
| Processor | Reusable code implementing one *type* of cross-document computation |
| Finding | One result row from a validation rule or processor run |
| Extractor | Reusable code that turns an uploaded file into structured data |

Full glossary of entities is in §5 (Data model).

## 3. Actors / user roles

| Role | Description | Primary use |
|---|---|---|
| Catalog Admin | Maintains service definitions, pricing, document types | Catalog Engine (FR-1) |
| Service Staff / Associate | Runs day-to-day engagements: uploads, tasks, verification | Workflow + Document Engine (FR-2, FR-3) |
| Reviewer / Partner | Approves findings, issues reports, resolves flagged documents | Document/Compute/Report review (FR-3, FR-6, FR-7) |
| Billing/Accounts staff | Manages invoices, payments, AR | Billing Engine (FR-4) |
| Client | Views their engagement status, uploads documents, pays invoices, downloads reports | Client-facing views (cross-cutting) |
| System (scheduler) | Triggers recurring engagement/invoice generation | FR-4.4 |

Authentication/authorization scheme (SSO, roles-to-permissions mapping) is an implementation
decision, not specified further here — the requirement is that every action in FR-1 through
FR-7 is attributable to a role and, for client-facing ones, to a specific client.

## 4. Functional requirements

Numbering follows the four/five capability areas from approach.md §3, §7 and §8.

### FR-1 Catalog Engine [§3.1, §4]

- FR-1.1 The system SHALL allow a Catalog Admin to create a `ServiceCategory`.
- FR-1.2 The system SHALL allow a Catalog Admin to create a `ServiceDefinition` under a
  category, comprising: name, description, a document checklist, an ordered list of process
  steps (each with a default SLA in days), a fee schedule, and eligibility rules.
- FR-1.3 Every edit to a published `ServiceDefinition` SHALL create a new **version**; existing
  versions are never mutated or deleted. [§5, row "regulator changes the process"]
- FR-1.4 The system SHALL allow a `ServiceDefinition` to be marked active/inactive. Inactive
  services SHALL NOT appear in "sell a new engagement" pickers but existing engagements
  referencing them SHALL continue to function unchanged. [§5, row "retire a service"]
- FR-1.5 The system SHALL allow bulk import of `ServiceDefinition`s from a CSV matching the
  shape of `kanakkupillai-services-master.csv` (columns: Category, Service, Slug, URL, What is
  it, Documents Required, Process, Timeline, Fees, Eligibility, Other Details). [§9 step 1]
- FR-1.6 The system SHALL allow a checklist item to optionally reference a reusable
  `DocumentType` (see FR-5) instead of being freeform text.
- FR-1.7 The system SHALL allow a `ServiceDefinition` to optionally declare a recurrence rule
  (e.g. annual, quarterly) used by FR-4.4.
- FR-1.8 The system SHALL allow a `ServiceDefinition` to optionally attach one or more
  `ReportTemplate`s (see FR-7).

### FR-2 Engagement / Workflow Engine [§3.2, §4]

- FR-2.1 The system SHALL allow Service Staff to create an `Engagement` for a `Client` against
  one specific version of a `ServiceDefinition`.
- FR-2.2 On creation, the system SHALL clone the service's `DocumentChecklistItem[]` into
  `EngagementDocument[]` (status `pending`) and its `ProcessStepItem[]` into
  `EngagementTask[]` (status `todo`), preserving order, owners-to-be-assigned, and due dates
  computed from each step's default SLA.
- FR-2.3 Each `EngagementTask` SHALL carry a `kind`: `manual` (default), `document_check`,
  `compute`, or `generate_report`. [§8, "no fifth engine"]
  - `manual` tasks change status only via explicit staff action (`todo → in progress → done` /
    `blocked`).
  - `document_check` tasks are driven by document extraction/validation results (FR-6).
  - `compute` tasks run a registered `Processor` (FR-6.5) and produce `Finding`s.
  - `generate_report` tasks run a registered `ReportGenerator` (FR-7) and produce an
    `EngagementReport`.
- FR-2.4 The system SHALL support task dependencies (a task cannot move to `done` until its
  declared prerequisite tasks are `done`), e.g. a manual "partner review" task depending on a
  `generate_report` task. [§8b]
- FR-2.5 The system SHALL track an `Engagement.status`: `open / on-hold / completed /
  cancelled`.
- FR-2.6 The system SHALL provide an engagement board (Kanban or equivalent list) showing every
  open engagement's tasks and documents grouped by status. [§9 step 4]
- FR-2.7 Changing a `ServiceDefinition` version SHALL NOT retroactively alter tasks/checklists
  of engagements already created against an earlier version. [§5]

### FR-3 Document Engine [§3.3, §4]

- FR-3.1 The system SHALL track each `EngagementDocument.status`:
  `pending → received → verified → rejected`.
- FR-3.2 A client or staff member SHALL be able to upload a file against a `pending`
  `EngagementDocument`, moving it to `received`.
- FR-3.3 Staff SHALL be able to move a `received` document to `verified` or `rejected`,
  optionally with a note. This manual decision path SHALL work identically whether or not
  automated extraction/validation (FR-6) is configured for that document's type — automation is
  additive, never a hard gate. [§7 "human stays the approver"]
- FR-3.4 A `DocumentChecklistItem` SHALL support `cardinality`: `single` (default) or
  `multiple` (optionally constrained to "one per period"), to support bulk uploads (e.g. 12
  monthly bank statements) against one checklist item. [§8, "practical gap"]

### FR-4 Billing / Accounting Engine [§3.4, §6]

- FR-4.1 On engagement creation (or per its `FeeSchedule` type), the system SHALL generate one
  or more `Invoice`s: one-time (at creation), milestone-based (on completion of a specific
  `EngagementTask`), or recurring (per FR-4.4).
- FR-4.2 The system SHALL record `Payment`s against `Invoice`s and compute outstanding balance.
- FR-4.3 The system SHALL provide, at minimum: AR by client, revenue by service/category, and
  cash received in a period, plus a basic AR-ageing view.
- FR-4.4 For any `ServiceDefinition` with a recurrence rule (FR-1.7), the system SHALL
  automatically create the next cycle's `Engagement` and `Invoice` on schedule, without manual
  re-entry. [§6, recurring compliance work]
- FR-4.5 The system SHALL support exporting invoices/payments/ledger entries (CSV or API) for
  import into an external accounting system (e.g. Tally, Zoho Books, QuickBooks). Full GST
  return filing, e-invoicing and e-way bills are explicitly NOT reimplemented in this system.
  [§6]

### FR-5 Document Type Catalog [§7]

- FR-5.1 The system SHALL maintain a reusable `DocumentType` catalog (PAN, GSTIN certificate,
  Aadhaar, address proof, MoA/AoA, bank statement, ...), independent of any one
  `ServiceDefinition`.
- FR-5.2 Each `DocumentType` MAY register one `Extractor` (code) that, given an uploaded file,
  produces structured `extractedFields` (e.g. `{number, name, issue_date, expiry_date}`).
- FR-5.3 Each `DocumentType` MAY have one or more `ValidationRule`s: declarative, parameterised
  checks — `{type: "checksum", algo: ...}`, `{type: "max_age_days", value: N}`, cross-field
  match against client record or another uploaded document.
- FR-5.4 A `ServiceDefinition`'s `DocumentChecklistItem` MAY reference an existing
  `DocumentType` at zero additional cost, and MAY override a rule parameter
  (`ruleOverrides[]`, e.g. a stricter recency limit) without duplicating the rule.
- FR-5.5 Adding a genuinely new `DocumentType` SHALL require exactly one new
  extractor/validation-rule registration, reusable by every future service referencing it — not
  a per-service implementation. [§5 row, §7]

### FR-6 Document Extraction, Validation and Cross-Document Computation [§7, §8]

- FR-6.1 On upload of a document bound to a `DocumentType` with a registered `Extractor`, the
  system SHALL run extraction automatically and store the result as `extractedFields` (flat
  documents) and/or `ExtractedLineItem[]` (tabular documents: ledgers, trial balances,
  statements, invoices — rows of `{date, account, description, debit, credit, ...}`).
- FR-6.2 After extraction, the system SHALL evaluate all bound `ValidationRule`s (single
  document) and `CheckRule`s (multiple documents/sources, with aggregation — `sum`, `count`,
  `latest` — a comparator, and a tolerance) and store the results.
- FR-6.3 Every rule evaluation SHALL produce a `Finding`: `{severity: info/warn/fail, message,
  amount?, sourceDocumentRefs[]}`. The same `Finding` shape SHALL be used for a simple
  single-field flag and for a multi-document reconciliation exception. [§8a]
- FR-6.4 Findings SHALL be surfaced to staff on the `received` document/engagement view as
  pass/warn/fail indicators. They SHALL NOT automatically transition a document to `verified`
  or `rejected` (see FR-3.3).
- FR-6.5 The system SHALL support registering a `Processor`: named, reusable code that reads an
  engagement's documents/line-items and performs procedural logic not expressible as a single
  declarative rule (e.g. sampling, materiality thresholds, multi-step reconciliation with
  carry-forwards), writing its results back as `Finding`s. A `Processor` run is triggered by a
  `compute`-kind `EngagementTask` (FR-2.3). [§8a]
- FR-6.6 A `Processor` and a `CheckRule`/`ValidationRule` SHALL be registered once per *type* of
  computation and referenced by any number of `ServiceDefinition`s — e.g. Statutory Audit, Tax
  Audit and Secretarial Audit MAY all reference the same reconciliation `Processor` with
  different parameters. [§5 row, §8a]

### FR-7 Report Generation [§8b]

- FR-7.1 The system SHALL support a `ReportTemplate`: data belonging to a `ServiceDefinition`
  (or shared across several), naming which `ReportGenerator` to run and with what parameters.
- FR-7.2 The system SHALL support registering a `ReportGenerator`: reusable code for one report
  *shape* — at minimum, a merge-field generator (for certificates/acknowledgement letters) and
  a structured financial-statement generator (for audit-type reports with schedules and a
  `Finding` annexure).
- FR-7.3 Running a `generate_report`-kind `EngagementTask` SHALL produce an `EngagementReport`
  instance with version, generated-by, generated-at, output file, and status
  (`draft → reviewed → issued`).
- FR-7.4 A downstream manual review/approval task MAY depend on a `generate_report` task being
  `done` (ordinary task dependency, FR-2.4), before the report can be marked `issued` and
  released to the client.

## 5. Data model (consolidated entity list)

This is the union of approach.md §4, §7 and §8, restated as one data dictionary. Field lists
are the minimum required by the functional requirements above; implementers may add storage
columns (audit timestamps, soft-delete flags, etc.) freely.

| Entity | Key fields | Notes |
|---|---|---|
| `ServiceCategory` | id, name | |
| `ServiceDefinition` | id, categoryId, version, name, status(active/inactive), recurrenceRule? | Versioned; never mutated once published |
| `DocumentChecklistItem` | id, serviceDefinitionId, name, documentTypeId?, cardinality(single/multiple/one-per-period), ruleOverrides[] | Template, cloned per engagement |
| `ProcessStepItem` | id, serviceDefinitionId, order, name, defaultSlaDays | Template, cloned per engagement |
| `FeeSchedule` | id, serviceDefinitionId, type(one-time/milestone/recurring), amount, cadence? | |
| `EligibilityRule` | id, serviceDefinitionId, field, operator, value | |
| `Client` | id, name, contact info | |
| `Engagement` | id, clientId, serviceDefinitionId, serviceDefinitionVersion, status | References ONE version |
| `EngagementDocument` | id, engagementId, checklistItemId, status(pending/received/verified/rejected), extractedFields{}, extractedLineItems[], ruleResults/findings[] | |
| `EngagementTask` | id, engagementId, stepItemId, kind(manual/document_check/compute/generate_report), status(todo/in progress/done/blocked), owner, dueDate, dependsOn[] | |
| `Invoice` | id, engagementId, amount, dueDate, status | |
| `Payment` | id, invoiceId, amount, date | |
| `DocumentType` | id, name, extractorKey? | Reusable catalog, ~60–70 entries |
| `ValidationRule` | id, documentTypeId or checklistItemId, type, params{} | Declarative |
| `CheckRule` | id, sources[], aggregation, comparator, tolerance | Generalised `ValidationRule`, cross-document |
| `Processor` | key, description | Registered code; run produces `Finding[]` |
| `Finding` | id, engagementDocumentId or engagementId, severity(info/warn/fail), message, amount?, sourceDocumentRefs[] | Shared shape, single & cross-document |
| `ReportTemplate` | id, serviceDefinitionId(s), reportGeneratorKey, params{} | |
| `ReportGenerator` | key, shape | Registered code |
| `EngagementReport` | id, engagementId, reportTemplateId, version, generatedBy, generatedAt, file, status(draft/reviewed/issued) | |

Entity-relationship notes:
- `ServiceDefinition` → `DocumentChecklistItem`/`ProcessStepItem`/`FeeSchedule`/
  `EligibilityRule` is 1-to-many, template-level.
- `Engagement` → `EngagementDocument`/`EngagementTask`/`Invoice` is 1-to-many, instance-level,
  produced by cloning the template at engagement-creation time (FR-2.2).
- `DocumentType` is shared across every `ServiceDefinition` that references it — not owned by
  any one service.
- `Processor`/`ReportGenerator`/`CheckRule` are registered once and referenced by key from
  many `ServiceDefinition`s/`EngagementTask`s — never duplicated per service.

## 6. Non-functional requirements

- NFR-1 **No-code catalog changes.** Every row of the §5 table in approach.md ("add a service",
  "retire a service", "regulator changes a step", "new category", "pricing change", "reuse an
  existing document check", "reuse an existing computation/report") SHALL be achievable via
  catalog admin screens/data edits, with zero application deploy. This is the primary
  acceptance bar for the whole system (see §7 Acceptance criteria).
- NFR-2 **Versioning integrity.** An in-flight `Engagement` SHALL never change behavior because
  its `ServiceDefinition` was edited after the engagement was created.
- NFR-3 **Human-in-the-loop.** No automated extraction, validation, `CheckRule`, or `Processor`
  result SHALL by itself change an `EngagementDocument` or `EngagementTask` to a terminal
  approved state (`verified`, `done` on a review task, `issued` report); a person must act.
- NFR-4 **Auditability.** Every status transition (document, task, invoice, report) and every
  `Finding` SHALL be attributable to an actor (user or `system`) and timestamped.
- NFR-5 **Extensibility cost shape.** Adding support for one more of the 228 catalogued
  services SHOULD, in the common case, require zero new code (pure data entry); only a
  genuinely new document type, computation type, or report shape requires new code, and that
  code is written once and reused thereafter.
- NFR-6 **Scale.** The system SHALL comfortably support the full 228-service catalog and the
  ~60–70 document types referenced across it, with room to roughly double both without
  redesign.
- NFR-7 **Data integrity for financial data.** Invoice/Payment amounts SHALL be stored as exact
  decimal values (no floating-point currency arithmetic).
- NFR-8 **Access control.** Every functional requirement in §4 SHALL be gated by the role table
  in §3; client-facing actions SHALL be scoped to that client's own engagements only.

## 7. Phased scope

Mirrors approach.md §9.

### Phase 1 — MVP (build first)
1. Seed the catalog from `kanakkupillai-services-master.csv` (FR-1.5).
2. Catalog admin: CRUD + versioning (FR-1.1–1.4).
3. "Sell a service" wizard → clones checklist/tasks/first invoice (FR-2.1–2.2, FR-4.1).
4. Engagement board (FR-2.6).
5. Invoices & payments, basic AR ageing (FR-4.2–4.3).

Acceptance: all `manual`-kind tasks only; no extraction/validation/cross-document/report
generation required to exist yet.

### Phase 2 — Document extraction & validation
- FR-3.4 (cardinality), FR-5 (DocumentType catalog), FR-6.1–6.4 (single/cross-field
  validation, `Finding`s surfaced to staff).
- Start with whichever document type causes the most manual rework today.

### Phase 3 — Cross-document computation & generated reports
- FR-6.1 tabular extraction (`ExtractedLineItem`), FR-6.2 `CheckRule`, FR-6.5–6.6 `Processor`,
  FR-7 report generation.
- Start with whichever audit-shaped service is first in the delivery pipeline.

## 8. Acceptance criteria (system-level)

- AC-1 A Catalog Admin can add a brand-new service (using only document types, process-step
  shapes, and fee types that already exist in the system) and have it sellable end-to-end —
  including invoice generation — with **zero code changes or deploys**.
- AC-2 Editing a live `ServiceDefinition` to v2 does not alter the tasks or documents of any
  engagement already created against v1.
- AC-3 A document bound to an existing `DocumentType` with a registered extractor/validator is,
  on upload, automatically extracted and validated, and the resulting `Finding`s are visible to
  staff before they click verify/reject — with the staff action still required.
- AC-4 A new audit-type service can be defined that reuses an existing `Processor` (e.g. a
  ledger-to-financials reconciliation) and an existing `ReportGenerator` shape, producing a
  reviewable `EngagementReport`, without writing a new processor or generator.
- AC-5 A recurring service (e.g. Annual Compliance) automatically produces its next cycle's
  engagement and invoice on schedule without manual re-creation.
- AC-6 Every one of the 228 services in `kanakkupillai-services-master.csv` can be represented
  as a `ServiceDefinition` using only the fields in §5 of this document (category, checklist,
  steps, fee, eligibility) — no service requires a schema change to be onboarded.

## 9. Out of scope (explicit)

- Full GST/e-invoicing/e-way-bill filing engine — export to Tally/Zoho/QuickBooks instead
  (FR-4.5).
- Payroll processing.
- Public marketing website / SEO landing pages.
- E-signature capture (assume a third-party integration; not built here).
- A general-purpose visual workflow/rules designer (BPMN-style) — deliberately rejected in
  favor of the simpler catalog-driven model. [§10]

## 10. Traceability

Every functional requirement above cites its source section in `approach.md` in square
brackets. The data model in §5 is the union of approach.md's §4 (core schema), §7 (document
validation extension) and §8 (cross-document computation + reporting extension) tables. The
phased scope in §7 mirrors approach.md §9 verbatim in ordering and rationale.
