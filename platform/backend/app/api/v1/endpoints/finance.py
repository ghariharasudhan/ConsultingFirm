"""Finance API (/finance). Finance sees billing across all teams."""

import uuid
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import staff_with
from app.core.db import get_db, utcnow
from app.core.errors import NotFound
from app.models import Attachment, Estimate, Invoice, Organisation, Payment, Service, ServiceRequest
from app.models.enums import CommercialStatus, InvoiceStatus, PaymentRecordStatus, StaffRole
from app.services import billing, views
from app.services.actor import Actor

router = APIRouter(prefix="/finance", tags=["finance"])
finance = staff_with(StaffRole.FINANCE)
OPEN_INV = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID]


class Waive(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class RecordPayment(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    paid_on: date
    mode: str = Field(pattern="^(bank_transfer|upi|cheque|card|cash)$")
    reference: str | None = Field(default=None, max_length=100)


class Verify(BaseModel):
    note: str | None = Field(default=None, max_length=500)


async def _invoice_rows(db, actor, stmt) -> list[dict]:
    invs = list((await db.execute(stmt.where(Invoice.firm_id == actor.firm_id))).scalars())
    if not invs:
        return []
    orgs = dict((await db.execute(select(Organisation.id, Organisation.name)
                                  .where(Organisation.id.in_({i.org_id for i in invs})))).all())
    reqs = dict((await db.execute(select(ServiceRequest.id, ServiceRequest.number)
                                  .where(ServiceRequest.id.in_({i.request_id for i in invs})))).all())
    full = {r["id"]: r for r in await views.invoices_for_requests(db, list({i.request_id for i in invs}))}
    out = []
    for i in invs:
        row = full[str(i.id)]
        row.update(customer=orgs.get(i.org_id), request_number=reqs.get(i.request_id))
        out.append(row)
    return out


@router.get("/dashboard")
async def dashboard(actor: Actor = Depends(finance), db: AsyncSession = Depends(get_db)):
    invs = await _invoice_rows(db, actor, select(Invoice))
    open_invs = [i for i in invs if i["status"] in OPEN_INV]
    pending_proofs = sum(1 for i in invs for p in i["payments"] if p["status"] == "submitted")
    est_pending = (await db.execute(select(ServiceRequest.id).where(
        ServiceRequest.firm_id == actor.firm_id,
        ServiceRequest.commercial_status.in_([CommercialStatus.ESTIMATE_PENDING, CommercialStatus.ESTIMATE_REJECTED])))).all()
    est_sent = (await db.execute(select(ServiceRequest.id).where(
        ServiceRequest.firm_id == actor.firm_id, ServiceRequest.commercial_status == CommercialStatus.ESTIMATE_SENT))).all()
    month = utcnow().date().replace(day=1)
    collected = sum((Decimal(p["amount"]) for i in invs for p in i["payments"]
                     if p["status"] == "verified" and p["paid_on"] >= month.isoformat()), Decimal("0"))
    return {
        "counts": {
            "estimates_to_prepare": len(est_pending), "estimates_awaiting_customer": len(est_sent),
            "proofs_to_verify": pending_proofs, "open_invoices": len(open_invs),
            "overdue_invoices": sum(1 for i in open_invs if i["overdue"]),
            "outstanding": str(sum((Decimal(i["outstanding"]) for i in open_invs), Decimal("0"))),
            "overdue_amount": str(sum((Decimal(i["outstanding"]) for i in open_invs if i["overdue"]), Decimal("0"))),
            "invoiced_this_month": str(sum((Decimal(i["total"]) for i in invs if i["invoice_date"] >= month.isoformat()), Decimal("0"))),
            "collected_this_month": str(collected),
        },
        "overdue": sorted([i for i in open_invs if i["overdue"]], key=lambda i: i["due_date"])[:8],
    }


@router.get("/estimates")
async def estimates(actor: Actor = Depends(finance), db: AsyncSession = Depends(get_db)):
    """Requests that need an estimate prepared, plus estimates awaiting the customer."""
    reqs = list((await db.execute(select(ServiceRequest).where(
        ServiceRequest.firm_id == actor.firm_id,
        ServiceRequest.commercial_status.in_([CommercialStatus.ESTIMATE_PENDING, CommercialStatus.ESTIMATE_SENT,
                                              CommercialStatus.ESTIMATE_REJECTED, CommercialStatus.ESTIMATE_APPROVED]))
        .order_by(ServiceRequest.submitted_at.desc()))).scalars())
    rows = await views.staff_request_rows(db, reqs)
    latest = {}
    for e in (await db.execute(select(Estimate).where(Estimate.request_id.in_([r.id for r in reqs]))
                               .order_by(Estimate.revision))).scalars() if reqs else []:
        latest[str(e.request_id)] = views._estimate(e)
    for r in rows:
        r["estimate"] = latest.get(r["id"])
    return rows


@router.get("/invoices")
async def invoices(status: str | None = None, actor: Actor = Depends(finance), db: AsyncSession = Depends(get_db)):
    stmt = select(Invoice).order_by(Invoice.invoice_date.desc(), Invoice.number.desc())
    if status == "open":
        stmt = stmt.where(Invoice.status.in_(OPEN_INV))
    elif status:
        stmt = stmt.where(Invoice.status == status)
    return await _invoice_rows(db, actor, stmt)


async def _inv(db, actor, invoice_id) -> Invoice:
    inv = await db.get(Invoice, invoice_id, with_for_update=True)
    if inv is None or inv.firm_id != actor.firm_id:
        raise NotFound("Invoice not found.")
    return inv


@router.post("/invoices/{invoice_id}/waive")
async def waive(invoice_id: uuid.UUID, body: Waive, actor: Actor = Depends(finance), db: AsyncSession = Depends(get_db)):
    await billing.waive_invoice(db, actor, await _inv(db, actor, invoice_id), body.reason)
    return {"ok": True}


@router.post("/invoices/{invoice_id}/payments", status_code=201)
async def record_payment(invoice_id: uuid.UUID, body: RecordPayment, actor: Actor = Depends(finance),
                         db: AsyncSession = Depends(get_db)):
    p = await billing.record_payment(db, actor, await _inv(db, actor, invoice_id), amount=body.amount,
                                     paid_on=body.paid_on, mode=body.mode, reference=body.reference)
    return {"id": str(p.id)}


@router.get("/payments")
async def payments(status: str = "submitted", actor: Actor = Depends(finance), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(
        select(Payment, Invoice, Organisation.name, ServiceRequest.number)
        .join(Invoice, Invoice.id == Payment.invoice_id)
        .join(Organisation, Organisation.id == Invoice.org_id)
        .join(ServiceRequest, ServiceRequest.id == Invoice.request_id)
        .where(Invoice.firm_id == actor.firm_id, Payment.status == status)
        .order_by(Payment.created_at)
    )).all()
    atts = {a.id: views._attachment(a) for a in (await db.execute(select(Attachment).where(
        Attachment.id.in_([p.proof_attachment_id for p, *_ in rows if p.proof_attachment_id])))).scalars()} if rows else {}
    return [{"id": str(p.id), "amount": str(p.amount), "paid_on": views.iso(p.paid_on), "mode": p.mode,
             "reference": p.reference, "status": p.status, "submitted_at": views.iso(p.created_at),
             "proof": atts.get(p.proof_attachment_id), "invoice_id": str(i.id), "invoice_number": i.number,
             "invoice_total": str(i.total), "invoice_outstanding": str(i.total - i.amount_paid),
             "customer": org, "request_number": num, "request_id": str(i.request_id)} for p, i, org, num in rows]


async def _payment(db, actor, payment_id) -> Payment:
    p = await db.get(Payment, payment_id, with_for_update=True)
    inv = await db.get(Invoice, p.invoice_id) if p else None
    if p is None or inv.firm_id != actor.firm_id:
        raise NotFound("Payment not found.")
    return p


@router.post("/payments/{payment_id}/verify")
async def verify(payment_id: uuid.UUID, body: Verify, actor: Actor = Depends(finance), db: AsyncSession = Depends(get_db)):
    await billing.verify_payment(db, actor, await _payment(db, actor, payment_id), approve=True, note=body.note)
    return {"ok": True}


@router.post("/payments/{payment_id}/reject")
async def reject(payment_id: uuid.UUID, body: Verify, actor: Actor = Depends(finance), db: AsyncSession = Depends(get_db)):
    await billing.verify_payment(db, actor, await _payment(db, actor, payment_id), approve=False, note=body.note)
    return {"ok": True}


@router.get("/ar-ageing")
async def ar_ageing(actor: Actor = Depends(finance), db: AsyncSession = Depends(get_db)):
    invs = list((await db.execute(select(Invoice).where(
        Invoice.firm_id == actor.firm_id, Invoice.status.in_(OPEN_INV)))).scalars())
    orgs = dict((await db.execute(select(Organisation.id, Organisation.name)
                                  .where(Organisation.id.in_({i.org_id for i in invs})))).all()) if invs else {}
    today = utcnow().date()
    buckets = ["current", "1_30", "31_60", "61_90", "90_plus"]
    by_org: dict[uuid.UUID, dict] = {}
    totals = dict.fromkeys(buckets, Decimal("0"))
    for i in invs:
        owed = i.total - i.amount_paid
        days = (today - i.due_date).days
        b = "current" if days <= 0 else "1_30" if days <= 30 else "31_60" if days <= 60 else "61_90" if days <= 90 else "90_plus"
        row = by_org.setdefault(i.org_id, {"org_id": str(i.org_id), "customer": orgs.get(i.org_id),
                                           **dict.fromkeys(buckets, Decimal("0")), "total": Decimal("0"), "invoices": 0})
        row[b] += owed
        row["total"] += owed
        row["invoices"] += 1
        totals[b] += owed
    rows = sorted(by_org.values(), key=lambda r: r["total"], reverse=True)
    fmt = lambda r: {k: (str(v) if isinstance(v, Decimal) else v) for k, v in r.items()}
    return {"rows": [fmt(r) for r in rows],
            "totals": {k: str(v) for k, v in totals.items()} | {"total": str(sum(totals.values(), Decimal("0")))}}
