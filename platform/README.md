# Service Platform

One application, three experiences:

| Path | Who | Design intent |
|---|---|---|
| `/` | Public visitors | Marketing website: services (live from the catalogue), about, leadership, clients, FAQ, contact form. Login is in the top bar. |
| `/portal` | Customers | Simple and guided: one main action per screen, plain-language status |
| `/work` | Service team member, reviewer, team lead, finance | Efficient: compact tables, keyboard shortcuts, split views |

Stack, following `C:\dev\ProjectGovernance`:
- **Backend:** FastAPI, SQLAlchemy 2 async, Postgres (SQLite for local dev), Alembic, APScheduler
- **Frontend:** Next.js 16, React 19, Tailwind 4, shadcn/ui, TanStack Query

The browser only ever calls `/api/v1/*` on the Next.js origin, and Next forwards those calls to FastAPI.

## Run locally

```bash
# backend (terminal 1)
cd backend
py -3.12 -m venv .venv && .venv/Scripts/pip install -r requirements-dev.txt
cp .env.example .env                      # SQLite by default; set DATABASE_URL for Postgres
.venv/Scripts/alembic upgrade head
.venv/Scripts/python -m app.seed.dev      # dev data: 10 staff, 4 customers, 15 requests
.venv/Scripts/python -m uvicorn app.main:app --reload --reload-dir app --port 8000

# frontend (terminal 2)
cd frontend
npm install
cp .env.example .env.local
npm run dev                               # http://localhost:3000
```

### Dev accounts

The login page lists all dev accounts.

- **Customers:** `priya@abc-enterprises.example`, `meena@kumarsons.example`, `arjun.mehta@example.com`. Password `Welcome@123`.
- **Staff:** email-only sign-in at `@acme-advisory.example`, for example `karthik`, `lakshmi` (lead), `deepa` (finance). This is only available when `AUTH_TYPE=no_password`. Staging and prod refuse to start with that setting; they use `AUTH_TYPE=entra`.

To reset the dev data:

```bash
rm dev.db
alembic upgrade head
python -m app.seed.dev
```

### Checks

```bash
cd backend  && .venv/Scripts/python -m pytest -q
cd frontend && npx tsc --noEmit && npx eslint src
```

## How it is built

### Configuration drives behaviour

Each service has immutable, numbered **versions**. When a request is created, it copies that version's document checklist and workflow steps. Each version carries the gates that control the request:

- `requires_estimate`
- `requires_review` (maker–checker)
- `payment_stage`: advance, before delivery, after delivery, or none
- `delivery_requires_payment`
- `sla_pauses_on_query`

Invoices are issued automatically at the configured stage.

### Status

A request has separate status dimensions: request, review, commercial, payment and current step. The customer sees one plain-language label derived from them in `app/services/status.py`.

### Rules live in `backend/app/services/`

| File | Contents |
|---|---|
| `workflow.py` | Lifecycle commands |
| `billing.py` | Estimates, invoices and payments |
| `access.py` | Authorisation |
| `views.py` | Read models; customer and staff views are built separately |

Every command:
1. checks permission and business gates,
2. writes the audit trail and notifications in the same transaction,
3. rejects edits based on stale data (`row_version`).

### Security

- Every route requires a session; a test enforces this.
- Customers are scoped to their own organisation; staff are scoped to their team; finance sees every team.
- Internal notes are stored in a separate table from customer queries.
- Files are served only after an authorisation check, and every view is logged.

## Public website

- **Pages:** `src/app/(site)/`. These are server-rendered so search engines index them, and the catalogue is re-read every 5 minutes.
- **Copy outside the catalogue** (tagline, stats, leadership, clients, FAQ, address): `src/content/site.ts`. **All of it is placeholder** and must be replaced with the firm's real details before launch. Clients' names need their permission.
- **Contact form:** posts to `POST /api/v1/public/enquiries`, which stores the enquiry and alerts team leads and finance in-app. It has a hidden bot trap and a per-IP limit; production should add a shared rate limit at the load balancer.

## Not done yet

- Website: staff screen to work through enquiries; self-service client sign-up (today a new client contacts the firm and staff create the login); privacy, terms and refund pages; real logo and images

- S3 storage backend (only the interface exists)
- Email delivery of notifications (in-app works)
- Customer email OTP and password reset
- Inviting co-users
- Admin screens (role 6): the catalog is loaded from `app/seed/catalog_data.py`
- Payment gateway
- Playwright end-to-end tests
- Postgres row-level security as a second layer of defence

Before go-live, review the service descriptions and fees. They come from market research (`kanakkupillai-services-master.csv`) and need rewriting in the firm's own voice and pricing.
