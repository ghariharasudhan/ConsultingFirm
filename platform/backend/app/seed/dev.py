"""Development seed: firm, staff, customers, catalog and service requests in
every lifecycle state. Requests are driven through the real service layer so
audit trails, numbering and gates are exactly what production produces.

    python -m app.seed.dev            # requires an empty, migrated database

DEV ONLY. All accounts share the password below and staff use email-only
sign-in (AUTH_TYPE=no_password).
"""

import asyncio
import io
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import AsyncSessionLocal, utcnow
from app.core.security import hash_password
from app.models import (
    Firm, Invoice, OrgMember, Organisation, Payment, Query, RequestDocument, RequestStep, Service,
    ServiceRequest, TeamMember, User, UserRole,
)
from app.models.enums import StaffRole
from app.seed.catalog_import import import_catalog
from app.services import billing, workflow
from app.services.actor import load_actor

DEV_PASSWORD = "Welcome@123"
STAFF_DOMAIN = "acme-advisory.example"

STAFF = [
    # name, email-local, team, roles, lead
    ("Lakshmi Narayanan", "lakshmi", "GST", ["member", "reviewer", "team_lead"], True),
    ("Karthik Raman", "karthik", "GST", ["member"], False),
    ("Divya Shankar", "divya", "GST", ["member", "reviewer"], False),
    ("Suresh Iyer", "suresh", "TAX", ["member", "reviewer", "team_lead"], True),
    ("Anitha Rao", "anitha", "TAX", ["member"], False),
    ("Rahul Menon", "rahul", "TAX", ["member", "reviewer"], False),
    ("Fatima Sheikh", "fatima", "CORP", ["member", "reviewer", "team_lead"], True),
    ("Vignesh Kumar", "vignesh", "CORP", ["member"], False),
    ("Deepa Krishnan", "deepa", None, ["finance"], False),
    ("Mohan Das", "mohan", None, ["finance"], False),
]

CUSTOMERS = [
    {"org": {"name": "ABC Enterprises Pvt Ltd", "kind": "company", "pan": "AABCA1234F", "gstin": "33AABCA1234F1Z5",
             "state_code": "33", "email": "accounts@abc-enterprises.example", "phone": "+91 44 4000 1234",
             "address": "12 Anna Salai, Chennai 600002"},
     "users": [("Priya Venkatesh", "priya@abc-enterprises.example", True),
               ("Ravi Subramanian", "ravi@abc-enterprises.example", False)]},
    {"org": {"name": "Kumar & Sons Traders", "kind": "company", "pan": "AAFFK5678K", "gstin": "29AAFFK5678K1Z2",
             "state_code": "29", "email": "office@kumarsons.example", "phone": "+91 80 2200 5678",
             "address": "45 MG Road, Bengaluru 560001"},
     "users": [("Meena Kumar", "meena@kumarsons.example", True)]},
    {"org": {"name": "Arjun Mehta", "kind": "individual", "pan": "BQRPM4321L", "state_code": "33",
             "email": "arjun.mehta@example.com", "phone": "+91 98400 11223", "address": "7 Besant Nagar, Chennai"},
     "users": [("Arjun Mehta", "arjun.mehta@example.com", True)]},
]


def pdf(title: str) -> io.BytesIO:
    """A tiny valid one-page PDF so uploaded files open in a viewer."""
    text = title.replace("(", "").replace(")", "")
    stream = f"BT /F1 18 Tf 72 720 Td ({text}) Tj ET".encode()
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
            b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    out, offsets = io.BytesIO(), []
    out.write(b"%PDF-1.4\n")
    for i, o in enumerate(objs, 1):
        offsets.append(out.tell())
        out.write(f"{i} 0 obj\n".encode() + o + b"\nendobj\n")
    xref = out.tell()
    out.write(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode())
    for off in offsets:
        out.write(f"{off:010d} 00000 n \n".encode())
    out.write(f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode())
    out.seek(0)
    return out


class Seeder:
    def __init__(self, db):
        self.db = db
        self.staff: dict = {}
        self.customers: dict = {}
        self.orgs: dict = {}
        self.services: dict = {}

    async def actor(self, key):
        user = self.staff.get(key) or self.customers.get(key)
        return await load_actor(self.db, user)

    async def setup(self):
        db = self.db
        firm = Firm(name=settings.firm_name, gstin="33AAACA0000A1Z9", state_code=settings.firm_state_code)
        db.add(firm)
        await db.flush()
        self.firm = firm
        teams = await import_catalog(db, firm)
        pw = hash_password(DEV_PASSWORD)
        for name, local, team, roles, lead in STAFF:
            u = User(firm_id=firm.id, email=f"{local}@{STAFF_DOMAIN}", full_name=name, kind="staff")
            db.add(u)
            await db.flush()
            for r in roles:
                db.add(UserRole(user_id=u.id, role=r))
            if team:
                db.add(TeamMember(team_id=teams[team].id, user_id=u.id, is_lead=lead))
            self.staff[local] = u
        for c in CUSTOMERS:
            org = Organisation(firm_id=firm.id, **c["org"])
            db.add(org)
            await db.flush()
            self.orgs[org.name] = org
            for name, email, admin in c["users"]:
                u = User(firm_id=firm.id, email=email, full_name=name, kind="customer", password_hash=pw)
                db.add(u)
                await db.flush()
                db.add(OrgMember(org_id=org.id, user_id=u.id, is_admin=admin))
                self.customers[email.split("@")[0]] = u
        await db.flush()
        self.services = {s.code: s for s in (await db.execute(select(Service))).scalars()}

    # ---- building blocks -------------------------------------------------
    async def draft(self, cust, org, code, fy=None, period=None, desc=None, priority="normal"):
        a = await self.actor(cust)
        return await workflow.create_draft(self.db, a, service_id=self.services[code].id, org_id=self.orgs[org].id,
                                           priority=priority, financial_year=fy, period=period, description=desc)

    async def upload_all(self, cust, req, skip_optional=True):
        a = await self.actor(cust)
        for d in await workflow.documents_of(self.db, req.id):
            if skip_optional and not d.mandatory:
                continue
            await workflow.upload_document(self.db, a, req, d, pdf(d.name), f"{d.name[:40].replace('/', '-')}.pdf",
                                           "application/pdf")

    async def submitted(self, cust, org, code, **kw):
        req = await self.draft(cust, org, code, **kw)
        await self.upload_all(cust, req)
        await workflow.submit(self.db, await self.actor(cust), req)
        return req

    async def pay_all(self, cust, req, finance="deepa", verify=True):
        for inv in (await self.db.execute(select(Invoice).where(Invoice.request_id == req.id,
                                                                Invoice.status == "issued"))).scalars():
            p = await billing.submit_payment_proof(self.db, await self.actor(cust), inv, amount=inv.total,
                                                   paid_on=date.today(), mode="upi", reference="UPI-" + inv.number[-4:],
                                                   proof_attachment_id=None)
            if verify:
                await billing.verify_payment(self.db, await self.actor(finance), p, approve=True, note=None)

    async def verify_docs(self, staff, req):
        a = await self.actor(staff)
        for d in await workflow.documents_of(self.db, req.id):
            if d.status == "received":
                await workflow.review_document(self.db, a, req, d, verify=True, note=None)

    async def run_steps(self, staff, req, n=None):
        a = await self.actor(staff)
        steps = await workflow.steps_of(self.db, req.id)
        for s in steps[: n if n is not None else len(steps)]:
            step = await self.db.get(RequestStep, s.id)
            await workflow.complete_step(self.db, a, req, step, None)

    async def estimate(self, staff, req, amount, send=True):
        return await billing.create_estimate(self.db, await self.actor(staff), req, amount=Decimal(amount),
                                             discount=Decimal("0"), tax_rate=Decimal("18"), scope_notes=(
                                                 "Covers the scope discussed. Out-of-pocket government fees billed at actuals."),
                                             send=send)

    async def deliver(self, staff, req, title="Acknowledgement"):
        a = await self.actor(staff)
        await workflow.add_deliverable(self.db, a, req, title, pdf(title), f"{title}.pdf", "application/pdf")
        await workflow.deliver(self.db, a, req, None)

    def backdate(self, req, days):
        """Shift a request's clock into the past to produce realistic SLA states."""
        delta = timedelta(days=days)
        req.submitted_at = req.submitted_at - delta if req.submitted_at else None
        req.due_at = req.due_at - delta if req.due_at else None
        req.created_at = req.created_at - delta

    # ---- scenarios -------------------------------------------------------
    async def scenarios(self):
        A, K, M = "ABC Enterprises Pvt Ltd", "Kumar & Sons Traders", "Arjun Mehta"
        fy = "2025-26"

        # Team queue (unassigned)
        r = await self.submitted("priya", A, "GST-RET", fy="2026-27", period="October 2026")
        r = await self.submitted("meena", K, "GST-REG", priority="urgent",
                                 desc="New branch in Bengaluru needs separate registration.")
        await self.pay_all("meena", r)
        self.backdate(r, 6)
        r = await self.submitted("arjun.mehta", M, "MSME")
        await self.pay_all("arjun.mehta", r)

        # GST-REG in progress, query open (waiting on customer)
        r = await self.submitted("priya", A, "GST-REG", desc="Registration for our new trading division.")
        await self.pay_all("priya", r)
        await workflow.allocate(self.db, await self.actor("karthik"), r)
        await self.verify_docs("karthik", r)
        await self.run_steps("karthik", r, 2)
        await workflow.raise_query(self.db, await self.actor("karthik"), r, subject="Rent agreement for new premises",
                                   body="The address proof is an electricity bill in the landlord's name. "
                                        "Please upload the rent agreement and a NOC from the landlord.",
                                   due_date=date.today() + timedelta(days=3), files=[])
        self.backdate(r, 3)

        # GST-RET returned by reviewer
        r = await self.submitted("meena", K, "GST-RET", fy="2026-27", period="September 2026")
        await workflow.allocate(self.db, await self.actor("divya"), r)
        await self.verify_docs("divya", r)
        await self.run_steps("divya", r)
        await workflow.submit_for_review(self.db, await self.actor("divya"), r, "Ready – ITC reversal of 4,200 noted.")
        await workflow.review_decision(self.db, await self.actor("lakshmi"), r, approve=False,
                                       comment="Recheck the ITC on invoice KS/221 – it is a blocked credit.")
        await workflow.reopen_step(self.db, await self.actor("divya"), r,
                                   (await workflow.steps_of(self.db, r.id))[1])
        self.backdate(r, 3)

        # GST annual return: estimate sent, awaiting customer approval
        r = await self.submitted("meena", K, "GST-ANNUAL", fy=fy)
        await workflow.allocate(self.db, await self.actor("lakshmi"), r)
        await self.estimate("lakshmi", r, "18000")

        # GST-LUT: advance invoice, customer uploaded proof → finance verification queue
        r = await self.submitted("priya", A, "GST-LUT", fy="2026-27")
        await self.pay_all("priya", r, verify=False)

        # Tax audit: estimate to prepare (finance)
        r = await self.submitted("priya", A, "TAX-AUDIT", fy=fy, desc="Turnover about ₹6.2 crore; books on Tally.")
        await workflow.allocate(self.db, await self.actor("suresh"), r)
        self.backdate(r, 2)

        # ITR in progress with a rejected document (customer must re-upload)
        r = await self.submitted("arjun.mehta", M, "ITR", fy=fy)
        await workflow.allocate(self.db, await self.actor("anitha"), r)
        docs = await workflow.documents_of(self.db, r.id)
        a = await self.actor("anitha")
        for d in docs:
            if d.status != "received":
                continue
            if d.name.startswith("Bank statements"):
                await workflow.review_document(self.db, a, r, d, verify=False,
                                               note="Only April–September is included. Please upload the full year.")
            else:
                await workflow.review_document(self.db, a, r, d, verify=True, note=None)
        self.backdate(r, 4)

        # ITR delivered and closed earlier
        r = await self.submitted("priya", A, "ITR", fy="2024-25")
        await workflow.allocate(self.db, await self.actor("rahul"), r)
        await self.verify_docs("rahul", r)
        await self.run_steps("rahul", r)
        await self.deliver("rahul", r, "ITR-V acknowledgement")
        await self.pay_all("priya", r)
        self.backdate(r, 40)

        # Annual compliance: pending review (CORP)
        r = await self.submitted("priya", A, "ROC-ANNUAL", fy=fy)
        await self.pay_all("priya", r)
        await workflow.allocate(self.db, await self.actor("vignesh"), r)
        await self.verify_docs("vignesh", r)
        await self.run_steps("vignesh", r)
        await workflow.submit_for_review(self.db, await self.actor("vignesh"), r, "AOC-4 and MGT-7 prepared.")
        self.backdate(r, 12)

        # Private limited registration in progress, overdue
        r = await self.submitted("meena", K, "PVT-REG", desc="Proposed names: Kumar Agritech, KS Agro Ventures.")
        await self.pay_all("meena", r)
        await workflow.allocate(self.db, await self.actor("vignesh"), r)
        await self.verify_docs("vignesh", r)
        await self.run_steps("vignesh", r, 2)
        self.backdate(r, 14)

        # Accounting delivered, invoice overdue (after-delivery billing)
        r = await self.submitted("meena", K, "ACCT", period="Q2 FY 2026-27")
        await workflow.allocate(self.db, await self.actor("anitha"), r)
        await self.estimate("anitha", r, "15000")
        await billing.decide_estimate(self.db, await self.actor("meena"), r,
                                      await billing.latest_estimate(self.db, r.id), approve=True, reason=None)
        await self.verify_docs("anitha", r)
        await self.run_steps("anitha", r)
        await self.deliver("anitha", r, "Q2 management accounts")
        self.backdate(r, 25)
        inv = (await self.db.execute(select(Invoice).where(Invoice.request_id == r.id))).scalar_one()
        inv.invoice_date -= timedelta(days=24)
        inv.due_date -= timedelta(days=24)

        # TDS return, unassigned, SLA at risk
        r = await self.submitted("priya", A, "TDS-RET", fy="2026-27", period="Q2 (Jul–Sep)")
        await self.pay_all("priya", r)
        self.backdate(r, 3)

        # Draft trademark
        await self.draft("priya", A, "TM-REG", desc="Protect the 'ABC Fresh' brand for packaged foods.")


async def main():
    async with AsyncSessionLocal() as db:
        if (await db.execute(select(func.count()).select_from(Firm))).scalar_one():
            raise SystemExit("Database already seeded. Recreate it (alembic downgrade base && upgrade head) first.")
        s = Seeder(db)
        await s.setup()
        await s.scenarios()
        await db.commit()
        n = (await db.execute(select(func.count()).select_from(ServiceRequest))).scalar_one()
    print(f"Seeded {len(STAFF)} staff, {sum(len(c['users']) for c in CUSTOMERS)} customers, {n} requests.")
    print(f"Customer password: {DEV_PASSWORD}   Staff: email-only sign-in (@{STAFF_DOMAIN})")


if __name__ == "__main__":
    asyncio.run(main())
