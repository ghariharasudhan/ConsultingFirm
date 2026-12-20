# Approach: A Generic Service-Delivery & Accounting Platform

## 1. The problem

We just catalogued 228 services a reference firm (Kanakkupillai) offers across 10 categories —
company registrations, licences, GST/tax filings, IP, RBI/IRDA licences, compliance filings,
legal drafting, etc. Our own firm will only offer a **subset** of these, and that subset will
**keep changing**: a new compliance form gets added, a licence type gets retired, a process
changes because MCA/GST/IRDAI updates a rule.

If we build the system around each service individually — a screen for "Private Limited
Company Registration", another for "GST LUT Filing", another for "Trademark Objection" — every
catalog change becomes a code change and a release. That doesn't scale to 228 services today,
let alone the ones we'll add next year.

**What we actually need:** a system where adding, retiring, or editing a service is a
**data edit**, not a code change.

## 2. The core idea

Every one of the 228 services we documented — no matter how different they look — reduces to
the same five things:

| Every service has... | Example (Private Limited Co. Registration) | Example (Trademark Objection) |
|---|---|---|
| a **category** | Startup | Trademark |
| a **document checklist** | PAN, address proof, DSC, MoA/AoA... | TM-48, examination report, usage affidavit... |
| an **ordered set of steps** | Obtain DSC → reserve name → file SPICe+ → get CoI | Review report → draft reply → file → hearing |
| a **fee** (one-time or recurring) | ₹4,372–₹21,614, one-time | Per-response fee |
| **eligibility/inputs** | 2 directors, 2 shareholders | An objection has been issued |

That's it. This is not a coincidence — it's why the master CSV we built has exactly these
columns for all 228 rows. So instead of writing 228 (or N) bespoke workflows, we write **one
generic engine** that can run *any* service described this way, and we keep the services
themselves as **data**: the Service Catalog.

```
 ┌─────────────────────────┐         ┌──────────────────────────────┐
 │      SERVICE CATALOG    │  reads  │        GENERIC ENGINE         │
 │  (data — no code here)  │ ───────▶│  (code — knows nothing about  │
 │                          │         │   any specific service)       │
 │ • categories             │         │ • clones a checklist          │
 │ • document checklists    │         │ • clones a task sequence      │
 │ • process steps          │         │ • generates an invoice        │
 │ • fee schedules          │         │ • tracks status end-to-end    │
 │ • eligibility rules       │         └──────────────┬─────────────────┘
 └─────────────────────────┘                        │ instantiates
            ▲ edited via                              ▼
            │ admin screen,               ┌──────────────────────────┐
            │ not a deploy                │   ENGAGEMENT (per client) │
            │                              │  = a live copy of the     │
 (add / retire / revise a service)         │  checklist + tasks +      │
                                            │  invoice for one client   │
                                            └──────────────────────────┘
```

## 3. The four generic engines

The whole platform is four small, service-agnostic engines sitting on top of the catalog. None
of them contain the word "trademark" or "GST" anywhere in their code — they only understand
"checklist item", "task", "amount", "status".

1. **Catalog Engine** — CRUD for `ServiceDefinition`s (our 228 seed rows, minus what we don't
   offer, plus whatever we add). Every edit creates a new **version**; nothing is deleted.
2. **Engagement (Workflow) Engine** — when a client is sold a service, it clones that service's
   step-template into a live, trackable task list (a simple status machine: `todo → in
   progress → done / blocked`, with owner + due date per task). Works identically whether
   there are 3 steps or 12.
3. **Document Engine** — clones the service's document checklist into per-engagement items
   (`pending → received → verified → rejected`), independent of what the documents actually are.
   Optionally, between `received` and `verified`, it can run an **extract + validate** step
   (§7–§8) — but that step is additive, not required, so it doesn't change how the other three
   engines work.
4. **Billing / Accounting Engine** — reads the service's fee schedule and turns it into
   invoices: one-time on engagement creation, milestone-based on task completion, or
   auto-renewing for recurring compliance work (e.g. *Annual Compliance*, *TDS Return Filing*
   every quarter). Feeds one simple ledger (invoices, receipts, AR by client/service).

## 4. The data model, in one page

```
ServiceCategory
  └─ ServiceDefinition (versioned: v1, v2, …)
       ├─ DocumentChecklistItem[]      (template)
       ├─ ProcessStepItem[]            (template, ordered, default SLA days)
       ├─ FeeSchedule                  (one-time | milestone | recurring + cadence)
       └─ EligibilityRule[]            (simple field/value checks, e.g. "entity_type = Pvt Ltd")

Client
  └─ Engagement (references ONE ServiceDefinition version)
       ├─ EngagementDocument[]         (cloned from DocumentChecklistItem, tracks status)
       ├─ EngagementTask[]             (cloned from ProcessStepItem, tracks status/owner/due)
       ├─ Invoice[] → Payment[]        (generated from FeeSchedule)
       └─ status (open / on-hold / completed / cancelled)
```

That's the entire core schema. Reports, staff assignment, notifications, client portal logins —
all of that is a thin layer that reads/writes these same tables; none of it requires touching
the catalog structure. (§7 adds a small, optional extension to `DocumentChecklistItem` and
`EngagementDocument` for services that need automated document checks, and §8 extends it
further for cross-document logic and generated reports — the shape above still holds.)

## 5. How this specifically solves "services will be added/changed"

| Change we need to make | What happens under this approach |
|---|---|
| Add a new service (new licence, new filing) | Insert one `ServiceDefinition` + its checklist/step/fee rows. No deploy. Live immediately in the catalog admin screen. |
| Retire a service we no longer offer | Flag it inactive. It disappears from "sell a new engagement" pickers; any **existing** engagements keep working because they point at a specific version, not a live reference. |
| A regulator changes the process (e.g. MCA adds a step) | Publish `ServiceDefinition v2`. New engagements use v2; engagements already in flight keep their v1 checklist/tasks (or are migrated deliberately — never silently). |
| A whole new category appears | Categories are data too — same insert, no schema change. |
| Pricing changes | Edit the `FeeSchedule` on the version; only affects new invoices going forward. |
| A service needs an automated check on a single upload (new in §7) | If it's a document type we already validate (PAN, GSTIN, address proof...), *reference* it on the checklist item — data only. A genuinely new document type needs one small, scoped extractor/validator added to a shared library — the only case in this table that touches code, and it's written once, reused by every future service that uses that document. |
| A service needs cross-document reconciliation or a generated report — e.g. an audit (new in §8) | If it reuses a computation or report shape we already built (a reconciliation `Processor`, a `ReportGenerator`), *reference* it with new parameters — data only. A genuinely new kind of computation or report layout is one new `Processor`/`ReportGenerator`, written once and reused by every future service that needs the same shape. |

Nothing else above requires a code change or a release. That's the test the design is built to pass.

## 6. Where "accounting" specifically lives

- Every `FeeSchedule` produces `Invoice` rows through one shared billing engine — a ₹4,372 Pvt
  Ltd registration and a recurring ₹X/quarter TDS filing use the *same* invoice generator, just
  a different cadence rule.
- `Payment`s reconcile against `Invoice`s → a simple ledger gives us AR by client, revenue by
  service/category, and cash received — enough for the firm's own books without building a
  full ERP.
- Recurring/compliance services (Annual Compliance, GST returns, TDS returns...) carry a
  **recurrence rule** on the `ServiceDefinition`; the engine auto-creates the next cycle's
  `Engagement` + `Invoice` on schedule, which is exactly the repeat-business pattern most of the
  228 cataloged services fall into (`05-compliance`, `03-gst`, `07-income-tax`).
- When we outgrow this, the ledger exports cleanly (CSV/API) into Tally, Zoho Books, or
  QuickBooks rather than us re-implementing GST invoicing, e-way bills, etc.

## 7. Handling "basic validation of what's inside an upload" (future need)

Today the Document Engine only tracks a checklist item's *status*
(`pending/received/verified/rejected`) — a human looks at the PDF and decides. The future need
is: for some services, automatically read the document and flag problems before a human looks
— e.g. "this PAN's checksum doesn't validate", "this address proof is 74 days old, limit is
60", "the name on the Aadhaar doesn't match the name on the PAN".

The risk is that this reintroduces exactly the problem we designed §2–§6 to avoid: if
validation logic were written *per service*, every new service would need new code again.

**The reason it doesn't have to work that way:** documents repeat far more than services do.
Across the 228 services we catalogued, the checklists are drawn from maybe 60–70 recurring
document types (PAN, Aadhaar, GSTIN certificate, MoA/AoA, address proof, bank statement, DSC,
Board resolution...). So we key validation off the **document type**, not the service — the
same trick we already used for services in §2:

| Concept | What it is | How it's added |
|---|---|---|
| `DocumentType` | PAN, GSTIN, Aadhaar, Address Proof, MoA, ... — a small, slow-growing, reusable catalog, separate from any one service | data |
| `Extractor` | one small piece of code per `DocumentType` (OCR / regex / LLM-extraction) that turns an upload into structured fields, e.g. `{number, name, issue_date, expiry_date}` | code — but only ~60–70 of these ever, shared by all 228+ services |
| `ValidationRule` | a declarative, parameterised check bound to a `DocumentType` or one checklist item — format/checksum (`{type: "checksum", algo: "pan"}`), recency (`{type: "max_age_days", value: 60}` — reuses the catalog's existing SLA-style fields), cross-field match (name on this doc vs. client record, or vs. another uploaded doc) | data |
| `DocumentChecklistItem.documentType` | most checklist items just *reference* a `DocumentType` that already exists | data — free for the 90% case |

The Document Engine's state machine gets one optional extra step, inserted between `received`
and `verified`, nothing else changes:

```
upload → EXTRACT (DocumentType's extractor → structured fields)
       → VALIDATE (run the bound ValidationRules → pass / warn / fail, each with a message)
       → staff sees a pre-filled item with flags, not a blank PDF
       → staff still makes the final call → verified / rejected
```

Two deliberate constraints:

- **A human stays the approver, always.** Validation results are `pass/warn/fail` badges shown
  to staff on the existing `received` state — they pre-fill and flag, they never silently
  auto-verify or auto-reject. This keeps the Document Engine's state machine unchanged; it's the
  same "human clicks verified" flow as today, just with better information in front of them.
- **The common case costs nothing to add.** A new service that needs a PAN, an address proof
  and an MoA — most of them — wires up validation by referencing three `DocumentType`s that
  already exist: zero new code. Only a genuinely novel document (say a patent drawing, or a
  bank net-worth certificate in a specific format) needs one new extractor/rule pair, written
  once and then reusable by every future service that needs the same document — the same
  amortised-cost pattern as the rest of this design.

This extends, rather than replaces, the schema in §4:

```
DocumentType
  ├─ Extractor                    (code, registered by DocumentType key)
  └─ ValidationRule[]             (data: {type, params}, reusable across every service)

ServiceDefinition
  └─ DocumentChecklistItem
       └─ documentType → DocumentType     (optional — unvalidated checklist items still work exactly as before)
       └─ ruleOverrides[]                 (optional per-service tweak, e.g. a stricter recency limit)

EngagementDocument
  ├─ extractedFields{}            (key/value, produced by the Extractor on upload)
  └─ ruleResults[]                (per ValidationRule: pass/warn/fail + message)
```

## 8. Big, cross-document logic and generated outputs (e.g., a statutory audit)

An audit is a harder case than §7 in two specific ways, and it's worth being precise about
both, because they need genuinely different (but still small, still reusable) additions.

**(a) The check isn't "is this one document valid" — it's "do figures across several documents
agree."** *"Extract the balance from the Income Statement and check it matches the Account
Ledger"* is a comparison **between two documents**, computed from data that may not even be a
single field — a ledger is hundreds of rows that have to be summed first. §7's model
(`DocumentType` → `Extractor` → `ValidationRule`, scoped to one document) doesn't cover this on
its own; it needs to be extended one level up, not replaced:

| Gap vs. §7 | What's added | Why it's still generic |
|---|---|---|
| A document is a **table**, not a form (ledger entries, trial balance rows, bank statement lines, invoice line items) | `ExtractedLineItem[]` on an `EngagementDocument` — generic `{date, account, description, debit, credit, ...}` rows, produced by the same kind of `Extractor` as §7, just emitting rows instead of a flat field set | The *shape* (a list of dated, categorised amounts) is identical for a ledger, a bank statement, or an expense report — one line-item extractor design serves all of them |
| A check spans **more than one document** in the same engagement | A `CheckRule` that is `ValidationRule` generalised: it can name **multiple sources** (e.g. `sum(ledger.lineItems where account="Cash") ≈ incomeStatement.fields.closing_balance`) and an aggregation (`sum`, `count`, `latest`) plus a tolerance | Still a declarative `{type, sources[], comparator, tolerance}` record — data, not a new function, for anything expressible as "aggregate and compare" |
| Some checks are genuinely **procedural**, not a one-line comparison (sampling, materiality thresholds, ageing analysis, multi-step reconciliation with carry-forwards) | A `Processor` — one named, reusable piece of code (e.g. `TrialBalanceTieOutProcessor`, `LedgerToFinancialsReconciliationProcessor`) that reads an engagement's documents/line-items and writes back results | This is the honest **escape hatch**: real audit judgement can't be squeezed into a declarative rule forever. But it's written **once per type of computation**, registered by key, and *reused* — Statutory Audit, Tax Audit and Secretarial Audit can all reference the same `LedgerToFinancialsReconciliationProcessor`. A new service that needs a check we already built references it for free; only a genuinely new *kind* of computation needs new code. |

Concretely, a `ValidationRule` from §7 is just the simplest possible `Processor` — a
single-document, declarative one. So §7 isn't superseded, it's the shallow end of one spectrum:
declarative single-document rule → declarative cross-document rule → full custom `Processor`,
same registry, same "reference it from the catalog" wiring, escalating cost only where the
logic genuinely demands it.

Both a `CheckRule` result and a `Processor` result land in the same generic shape — a
**`Finding`**: `{ severity: info/warn/fail, message, amount?, sourceDocumentRefs[] }`. That one
table is what both a simple "PAN checksum failed" flag *and* a full audit exception list
("Cash ledger balance ₹4,12,300 does not tie to Income Statement ₹4,08,900 — ₹3,400
unreconciled") render as, in the same UI, to the same staff review screen.

**(b) The output isn't a status, it's a document we hand to the client** — the audit report
itself, with figures, schedules and findings pulled from the engagement. This is the mirror
image of document *intake*: instead of extracting structure out of an upload, we're merging
structure *into* a template. Same "template is data, renderer is reusable code" split as
everywhere else in this design:

| Concept | What it is |
|---|---|
| `ReportTemplate` | belongs to a `ServiceDefinition` (or shared across several); says *which* `ReportGenerator` to run and with what parameters — data |
| `ReportGenerator` | one reusable piece of code per **shape** of report (a merge-field letter/certificate generator for simple cases; a structured financial-statement-with-schedules generator for complex ones) — code, but one per report *shape*, reused by every service that produces that shape |
| `EngagementReport` | a generated output instance: version, generated-by, generated-at, file, status (`draft → reviewed → issued`) — the output-side mirror of `EngagementDocument` |

A simple filing-acknowledgement summary is a merge-field template (zero code, pure data
binding). The audit report — opinion paragraph, balance sheet, P&L, schedules, the `Finding`
list as an annexure — is backed by a purpose-built `ReportGenerator`, written once, and then
just *referenced* by Statutory Audit, Tax Audit or any future audit-shaped service that needs
the same layout.

**Neither of these needs a fifth engine.** They plug into the existing Workflow Engine (§3.2)
by giving an `EngagementTask` a `kind`: `manual` (today's default), `document_check` (§7),
`compute` (runs a `Processor`, produces `Finding`s), or `generate_report` (runs a
`ReportGenerator`, produces an `EngagementReport`). The task board in §9 still shows one list of
tasks moving `todo → in progress → done`; some of them just run code when they're picked up
instead of waiting for a human click. A partner reviewing and issuing the report is still a
plain manual task that depends on the `generate_report` task being `done` — ordinary task
dependency, nothing new.

**One more practical gap this closes:** audits also mean *many* uploads per document type (12
months of bank statements, a full year's ledger export, dozens of invoices) rather than one
file per checklist item. That's a small, generic addition too — `DocumentChecklistItem` gets a
`cardinality` (`single` vs. `multiple`, optionally `one per period`), and `ExtractedLineItem`
rows simply accumulate across however many files were uploaded against that item before a
`Processor` runs over all of them together.

**So — new tables, yes, but a small, fixed, reusable set, not one per service:**
`ExtractedLineItem`, `CheckRule` (§7's `ValidationRule`, generalised), `Processor` (+ its
per-run results), `Finding` (replaces/subsumes `ruleResults` from §7), `ReportTemplate`,
`EngagementReport`. Every one of them is shared across all 228+ services; what grows per
service is only the **registry entries and catalog bindings** pointing at them, which is data,
not schema.

## 9. Minimal first build (what to actually build first)

1. **Seed the catalog** directly from `kanakkupillai-services-master.csv` — every row already
   has category, documents, process steps and fees, so this is an import script, not new
   authoring. Mark which of the 228 we actually offer; that's day-one usable content.
2. **Catalog admin** — a plain table CRUD screen over `ServiceDefinition` (+ versioning).
3. **"Sell a service" wizard** — pick client + service → engine clones checklist, tasks, and
   drafts the first invoice.
4. **Engagement board** — one Kanban/list view per engagement showing tasks and documents by
   status (this *is* the day-to-day workflow tool).
5. **Invoices & payments** — list, mark paid, basic AR ageing.

Reporting, staff workload views, client self-service portal, WhatsApp/email reminders — all
bolt onto steps 1–5 later without touching the core model. **Document extraction/validation
(§7) is a deliberate phase-2**, and **cross-document logic + generated reports (§8) a phase-3**:
the Document Engine's `pending/received/verified/rejected` states and the plain `manual` task
already work without either, so both are layered in later, service by service — §7 starting
with whichever document type causes the most manual rework today, §8 starting with whichever
audit-shaped service is first in the pipeline.

## 10. Why this is the right amount of "generic"

We deliberately did **not** reach for a full BPMN/rules engine — that would be over-engineering
for what a "service" actually needs. The proof that the simpler model is sufficient: all 228
real, wildly different services we captured (a 20-year patent, a same-day HRA calculator lookup,
a multi-month NBFC licence) already fit the same five-field shape in one CSV. If the catalog we
already built fits the model, the model is the right size.
