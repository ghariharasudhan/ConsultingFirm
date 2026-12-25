# Service Platform

One application, three experiences:

| Path | Who | Purpose |
|---|---|---|
| `/` | Public visitors | Website: services (live from the catalog), contact form, "Request a service" |
| `/request` | Anyone | Existing customers sign in; new customers register together with their first request |
| `/portal` | Customers | Their requests, documents, payments and tickets |
| `/work` | Staff | My work, team queue, finance, review, customer approvals, and admin screens |

Stack, following `C:\dev\ProjectGovernance`:
- **Backend:** FastAPI, SQLAlchemy 2 async, Postgres (SQLite for local dev), Alembic
- **Frontend:** Next.js 16, React 19, Tailwind 4, shadcn/ui, TanStack Query

The browser only ever calls `/api/v1/*` on the Next.js origin, and Next forwards those calls to FastAPI.

## Run locally

```bash
# backend (terminal 1)
cd backend
py -3.12 -m venv .venv && .venv/Scripts/pip install -r requirements-dev.txt
cp .env.example .env                      # SQLite by default; set DATABASE_URL for Postgres
.venv/Scripts/alembic upgrade head
.venv/Scripts/python -m app.seed.admin --email you@firm.com --name "Your Name"
.venv/Scripts/python -m uvicorn app.main:app --reload --reload-dir app --port 8000

# frontend (terminal 2)
cd frontend
npm install
cp .env.example .env.local
npm run dev                               # http://localhost:3000
```

The seed creates the system statuses, the Administrator role, one admin user and the **service catalog** (101 document types, 3 teams, 10 categories, 228 services, from `app/seed/catalog_data.json`). It creates no staff, customers or requests.
It prints a link for setting the admin's password; pass `--password` (or set `ADMIN_PASSWORD`) to set one directly.
To load or top up the catalog on its own: `python -m app.seed.catalog`. It only adds what is missing, so admin edits are kept; `--refresh` overwrites the services in the file with the file's version, except their team and deployed flag.

Customers see only **published** services (the `deployed` column). 14 are published after a fresh load.

### Setting up data by hand

Sign in as the admin, then:

1. **Staff, teams & roles**: add roles (sets of permissions) and staff, and put staff in the loaded teams. Each new user gets a set-password link.
2. **Services**: review a loaded service (questions, documents, fees, timeline, workflow steps, the statuses it uses), set your own fees, then press **Publish service**. The loaded fees are reference prices.
   **Document types** is the master list customers choose from when uploading.
3. **Status master**: add any extra agent statuses (for example "Waiting at department").
4. Open `/request` in a private window and register as a new customer. The registration appears under **Customer approvals**; approving it creates the customer, their user ID and the service request together.

### Emails

With no `SMTP_HOST`, emails are written to the backend log, and in development the screens also show the links (set password, reset password) that the email would carry. Production refuses to start without `SMTP_HOST`.

### Checks

```bash
cd backend  && .venv/Scripts/python -m pytest -q
cd frontend && npx tsc --noEmit && npx eslint src
```

## How it is built

### Sign-in

Customers and staff sign in with email and password (scrypt hashes, session cookie). Passwords are set via one-time links (48 hours) sent on approval, on staff creation and on "forgot password".

### Statuses and workflow

One configurable status list serves every service (`app/services/statuses.py`, editable under Status master):

Submitted → Estimate Approval → Advance Payment → Work In Progress ↔ agent statuses → Review → Pre-Delivery Payment → Final Payment / Completed.

Each service turns the optional statuses on or off. A request copies the service's flags, steps and SLA when it is created, so later edits to the service don't change requests already running.

- **Estimate:** Finance sends the amount and the customer approves it; no money moves. Estimate Approval and Advance Payment are switched on separately per service.
- **Payments:** Finance requests an amount, the customer reports the payment (mode, reference, proof), and Finance confirms it or returns it as not found.
- **Work items:** one per workflow step, with a checklist, files, remarks and partial review.
- **Tickets:** external (with the customer) or internal. Waiting for the customer pauses the SLA.
- **SLA:** computed on read, and paused while the request waits for the customer or a third party.

### Service catalog tables

| Table | Holds |
|---|---|
| `services` | Name, texts, `deployed`, timeline (`timeline_min_days`, `timeline_max_days`, working or calendar days, `timeline_condition`), SLA days, statuses used |
| `document_types` | Master list: code, name, description |
| `service_documents` + `service_document_types` | Each document asked for, its explanation, and the document types it accepts |
| `service_fees` | Fee lines with numeric amounts (`professional`, `government`, `late_fee`, `requirement`); an empty amount means "on request" |
| `service_steps`, `service_fields`, `service_notes` | Workflow steps, questions, and eligibility / deadline / detail lines |

Each uploaded file stores the document type the customer chose (`request_document_files.document_type_id`). A request copies the documents, explanations and accepted types when it is created.

### Rules live in `backend/app/services/`

| File | Contents |
|---|---|
| `workflow.py` | Lifecycle commands |
| `registrations.py` | Approve or reject a new customer |
| `accounts.py` | Password links |
| `doctypes.py` | Document types a document accepts, and checking the one chosen at upload |
| `views.py` | Read models; customer and staff views are built separately |
| `actor.py`, `permissions.py` | Who may do what |

### Security

- Every route requires a session except the public ones; a test enforces this.
- Customers see only their own customer's requests. Staff see their teams' requests, or all requests with the `view_all` permission.
- Files are served only after an access check.

## Public website

- **Pages:** `src/app/(site)/`. They are server-rendered and re-read the catalog every 5 minutes.
- **Copy outside the catalog** (tagline, stats, leadership, clients, FAQ, address): `src/content/site.ts`. **It is placeholder** and must be replaced before launch.

## Not done yet

- S3 storage backend (only the interface exists)
- Payment gateway
- Staff screen for website enquiries (today they are emailed to approvers)
- Inviting extra users for a customer
- Sample customers and requests for demos
- Playwright end-to-end tests
