# Set up and test the platform

Commands are for **PowerShell** on Windows, starting in `C:\dev\ConsultingFirm\platform`.

## 1. What you need

- Python 3.12 (`py -3.12 --version`)
- Node.js (`node -v`)
- No Postgres or mail server: local runs use SQLite and print emails to the backend log.

## 2. First-time setup

### Backend

```powershell
cd backend
py -3.12 -m venv .venv                      # skip if .venv exists
.venv\Scripts\pip install -r requirements-dev.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
.venv\Scripts\alembic upgrade head
.venv\Scripts\python -m app.seed.admin --email admin@example.com --name "Admin"
```

The last command creates the statuses, the Administrator role, your admin user and the service catalog, then prints a **set-password link**. Open it after both servers are running (step 3).

- To set the password directly, add `--password "Passw0rd-123"`.
- Passwords need at least 10 characters, with a letter and a number.
- Running the command again is safe. Without `--password` it prints a new link.

**Starting over:** stop the backend, rename `dev.db` and the `storage` folder (if present), then run `alembic upgrade head` and the seed again. If you already have a `dev.db`, it has an admin: use "Forgot password" on the sign-in page, or re-run the seed with that admin's email.

### Frontend

```powershell
cd ..\frontend
npm install
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

## 3. Run it

Terminal 1:

```powershell
cd C:\dev\ConsultingFirm\platform\backend
$env:PYTHONUTF8 = "1"                       # keeps ₹ in logged emails from failing
.venv\Scripts\python -m uvicorn app.main:app --reload --reload-dir app --port 8000
```

Terminal 2:

```powershell
cd C:\dev\ConsultingFirm\platform\frontend
npm run dev
```

Open <http://localhost:3000>. Now open the set-password link from step 2, or sign in at `/login`.

## 4. Create roles and staff

Sign in as the admin and go to **Staff, teams & roles**. The seed already made three teams: GST Team, Tax & Audit Team, and Registrations & Compliance Team. Each comes with its services. To change them, go to **Services**: edit a category (bottom of the page) and pick a team to move all its services, or open one service and change its team.

### Roles tab → Add role

| Role | Tick this permission |
|---|---|
| Agent | Work on requests of their teams |
| Finance | Request and confirm payments |
| Reviewer | Review work before delivery |
| Approver (optional) | Approve new customers |

The admin already has every permission, so you can approve customers as the admin.

### Staff tab → Add staff member

| Name | Email (user ID) | Role | Team |
|---|---|---|---|
| Asha Agent | agent@example.com | Agent | Tax & Audit Team, tick **Team lead** |
| Farah Finance | finance@example.com | Finance | none |
| Ravi Reviewer | reviewer@example.com | Reviewer | none |

After each **Add**, a set-password link appears on screen. Open it in a separate browser window (see below) and set the password.

Setting a password signs you in as that person. To stay signed in as several people at once, use separate **Chrome profiles** or different browsers. All private windows of one browser share the same session.

| Window | Signed in as |
|---|---|
| A | Admin |
| B | Agent |
| C | Finance |
| D | Reviewer |
| E | Customer |

## 5. Enable a service

Go to **Admin → Services**. 228 services are loaded and 14 are published. Customers see only published ones.

- **Quick on/off:** tick or untick the **Published** box in the list, or open the service and press **Publish service** / **Withdraw service**.
- **Find one:** use the search box or the "Published" filter.

For the walkthrough, open **Tax Audit** and:

1. Open the **Statuses** tab and check that Estimate Approval, Advance Payment, Review and Pre-Delivery Payment are ticked. Also tick **Final Payment**, so one run covers every stage.
2. Check it says **Published** beside the service name. If not, press **Publish service**.
3. Press **Save service**.

Do this **before** the customer registers. A request copies the service's settings when it is created.

## 6. Walkthrough: one request from start to finish

Have any small PDF ready to use for uploads.

| # | Window | Action | Expected status |
|---|---|---|---|
| 1 | E | Open `/request`, choose **Tax Audit**. Under **New customer**, fill the three steps with email `meena@example.com`, add a file or two, accept, and **Send for approval** | Registration number shown |
| 2 | A | **Customer approvals** → open it → **Approve and create** | Submitted |
| 3 | E | Open the set-password link shown on the approval screen | Portal shows the request |
| 4 | B | **Team queue** → open the request → **Allocate to me** | Submitted |
| 5 | B | Press **Mark as reviewed** on every document received (upload any required one that is missing first), then **Move to Estimate Approval** in the Next step panel (it appears when every document is ready) | Estimate Approval |
| 6 | C | **My work** → open it → enter the estimated amount → **Send estimate** | Estimate Approval |
| 7 | E | Open the request → **Approve estimate** | Advance Payment |
| 8 | C, E, C | **Request payment** with the advance amount; the customer records it with **Payment made**; **Acknowledge and move to Work In Progress** | Work In Progress |
| 9 | B | Open each work item, tick the checklist, add a file (at least one as **Final document**), **Mark complete** | Work In Progress |
| 10 | B | **Send for review** in the Next step panel. All completed items go; untick one to keep it back. At least one file must be attached | Review |
| 11 | D | **My work** → open it → **Approve** each item → **Finish review** in the Next step panel (it appears when every item is decided) | Work In Progress |
| 12 | B | **Ask for pre-delivery payment** | Pre-Delivery Payment |
| 13 | C, E, C | Request the payment, record it, confirm it (as in 8) | Work In Progress |
| 14 | B | Under **Delivery**, pick the files and press **Deliver** | Final Payment |
| 15 | C, E, C | Request, record, confirm | **Completed** |
| 16 | E | Check **Your documents**: the delivered files download | Completed |

## 7. Other things to test

| Scenario | Steps | Expected |
|---|---|---|
| Question to the customer | Agent, during Work In Progress: **Tickets → New → External**, keep **Waiting for customer** ticked. Customer replies under **Questions** | Client Inputs with the SLA paused, then back to Work In Progress |
| Document problem | Agent, at Submitted: **Raise issue** on a document. Customer uploads again | Request stays Submitted, Pending with Customer, SLA paused. Customer sees "Please upload again"; the upload brings it back to the agent. Closing the ticket also ends the issue: the document is To review again |
| Payment not found | Finance: type a reason → **Send back** | Customer is asked to pay or record again |
| Changes in review | Reviewer: write a comment → **Ask for changes** → **Finish review** | Item shows Changes requested; an internal ticket is created |
| Reject a registration | Register another email, then **Reject with reason** | The reason is in the backend log |
| Cancel | Agent, before work starts: **Cancel request** | Cancelled |
| Existing customer | Sign in as the customer → **Request a service** | New request, no approval needed |
| Request received by email | Agent: **New request** → choose the customer, **Received by: Email**, the service, then **Create request** | The agent sees **Created by: Agent**. The customer sees it in the portal as **Our agent** and is emailed (backend log) |
| Withdraw a service | Open it and press **Withdraw service** | Gone from `/request` and the portal at once; public website pages update within 5 minutes |
| Access control | Sign in as the customer and open `/work` | Sent back to `/portal` |

## 8. Automated checks

```powershell
cd C:\dev\ConsultingFirm\platform\backend
.venv\Scripts\python -m pytest -q           # uses its own temporary database

cd ..\frontend
npx tsc --noEmit
npx eslint src
```

There are no browser end-to-end tests yet, so `npm run test:e2e` has nothing to run.

## 9. Troubleshooting

| Problem | Fix |
|---|---|
| `tsc` reports missing modules under `.next/types` | Stale cache from removed pages. Stop `npm run dev`, then `Remove-Item -Recurse -Force .next` in `frontend` |
| Pages load but data does not | Check the backend is running on port 8000 |
| "Too many" errors while testing sign-in or registration | Limits are 8 sign-ins per 10 minutes and 5 registrations per hour. Restart the backend |
| Set-password link rejected | It works once and lasts 48 hours. Use **Resend invite** / **Reset link**, or "Forgot password" |
| No email arrives | Expected locally: emails are printed in terminal 1. To send real mail, set `SMTP_HOST` and related values in `backend\.env` |
| "This email already has an account" | Use a different email, or sign in with that one |
| Reviewer cannot approve | A person cannot review their own work; use a different user from the agent |
| `UnicodeEncodeError` in the backend log | Set `$env:PYTHONUTF8 = "1"` before starting the backend |
