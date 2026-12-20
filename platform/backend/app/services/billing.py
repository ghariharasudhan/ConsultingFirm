"""Estimates, invoices and payments, plus the request-level payment status and
automatic closure that depend on them."""

import uuid
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.db import utcnow
from app.core.errors import DomainError, InvalidInput, NotFound
from app.models import (
    Estimate, Invoice, Organisation, Payment, ServiceRequest, ServiceVersion, User, UserRole,
)
from app.models.enums import (
    CommercialStatus, EstimateStatus, InvoiceStatus, PaymentRecordStatus, PaymentStage, PaymentStatus,
    RequestStatus, StaffRole,
)
from app.services import activity
from app.services.access import ensure_commercial, ensure_customer_of, ensure_finance
from app.services.actor import Actor
from app.services.counters import next_invoice_number

CENT = Decimal("0.01")
INVOICE_TERMS_DAYS = 7
SETTLED = {PaymentStatus.PAID, PaymentStatus.WAIVED, PaymentStatus.NOT_REQUIRED}


def money(v) -> Decimal:
    return Decimal(v).quantize(CENT, rounding=ROUND_HALF_UP)


async def finance_user_ids(db: AsyncSession, firm_id: uuid.UUID) -> list[uuid.UUID]:
    rows = await db.execute(
        select(User.id).join(UserRole, UserRole.user_id == User.id)
        .where(User.firm_id == firm_id, UserRole.role == StaffRole.FINANCE, User.is_active.is_(True))
    )
    return list(rows.scalars())


# --------------------------------------------------------------------------- estimates

async def latest_estimate(db: AsyncSession, request_id: uuid.UUID) -> Estimate | None:
    return (await db.execute(
        select(Estimate).where(Estimate.request_id == request_id).order_by(Estimate.revision.desc()).limit(1)
    )).scalar_one_or_none()


async def create_estimate(db, actor: Actor, req: ServiceRequest, *, amount: Decimal, discount: Decimal,
                          tax_rate: Decimal, scope_notes: str | None, send: bool) -> Estimate:
    ensure_commercial(actor, req)
    if req.status in {RequestStatus.DRAFT, RequestStatus.DELIVERED, RequestStatus.CLOSED, RequestStatus.CANCELLED}:
        raise DomainError("An estimate can only be prepared for an open, submitted request.")
    if req.commercial_status == CommercialStatus.ESTIMATE_APPROVED:
        raise DomainError("The customer has already approved an estimate.")
    if amount <= 0 or discount < 0 or discount >= amount:
        raise InvalidInput("Amount must be positive and the discount smaller than the amount.")
    prev = await latest_estimate(db, req.id)
    if prev and prev.status in {EstimateStatus.DRAFT, EstimateStatus.SENT}:
        prev.status = EstimateStatus.SUPERSEDED
    taxable = money(amount - discount)
    tax = money(taxable * tax_rate / 100)
    est = Estimate(request_id=req.id, revision=(prev.revision + 1) if prev else 1, amount=money(amount),
                   discount=money(discount), tax_rate=tax_rate, tax_amount=tax, total=taxable + tax,
                   scope_notes=scope_notes, status=EstimateStatus.DRAFT, created_by_id=actor.id)
    db.add(est)
    await db.flush()
    await activity.record(db, actor, "estimate.created", f"Estimate revision {est.revision} prepared ({est.total})",
                          request=req, entity="estimate", entity_id=est.id)
    if send:
        await send_estimate(db, actor, req, est)
    return est


async def send_estimate(db, actor: Actor, req: ServiceRequest, est: Estimate) -> None:
    ensure_commercial(actor, req)
    if est.status != EstimateStatus.DRAFT:
        raise DomainError("Only a draft estimate can be sent.")
    est.status = EstimateStatus.SENT
    est.sent_at = utcnow()
    req.commercial_status = CommercialStatus.ESTIMATE_SENT
    await activity.record(db, actor, "estimate.sent", f"Estimate revision {est.revision} sent for approval",
                          request=req, entity="estimate", entity_id=est.id, customer_visible=True)
    await activity.notify_customer(db, req, f"{req.number}: estimate ready for your approval",
                                   f"Total {est.total}. Please review and approve to proceed.")
    from app.services.workflow import sync_sla_pause  # local import: workflow imports billing
    await sync_sla_pause(db, req)


async def decide_estimate(db, actor: Actor, req: ServiceRequest, est: Estimate, *, approve: bool,
                          reason: str | None) -> None:
    ensure_customer_of(actor, req)
    if est.request_id != req.id or est.status != EstimateStatus.SENT:
        raise DomainError("This estimate is not awaiting your decision.")
    est.decided_at = utcnow()
    est.decided_by_id = actor.id
    if approve:
        est.status = EstimateStatus.APPROVED
        req.commercial_status = CommercialStatus.ESTIMATE_APPROVED
        summary = f"Customer approved estimate revision {est.revision}"
    else:
        if not reason:
            raise InvalidInput("Please tell us why you are rejecting the estimate.")
        est.status = EstimateStatus.REJECTED
        est.rejection_reason = reason
        req.commercial_status = CommercialStatus.ESTIMATE_REJECTED
        summary = f"Customer rejected estimate revision {est.revision}: {reason}"
    await activity.record(db, actor, "estimate.approved" if approve else "estimate.rejected", summary,
                          request=req, entity="estimate", entity_id=est.id, customer_visible=True)
    await activity.notify_staff(db, [req.assignee_id, *await finance_user_ids(db, req.firm_id)], req,
                                f"{req.number}: estimate {'approved' if approve else 'rejected'}", reason)
    from app.services.workflow import sync_sla_pause
    await sync_sla_pause(db, req)
    if approve:
        version = await db.get(ServiceVersion, req.service_version_id)
        if version.payment_stage == PaymentStage.ADVANCE:
            await issue_invoice(db, None, req, base_amount=est.amount - est.discount, tax_rate=est.tax_rate,
                                description=f"Advance – {await _service_name(db, req)}", trigger="advance")


# --------------------------------------------------------------------------- invoices

async def _service_name(db, req: ServiceRequest) -> str:
    from app.models import Service
    return (await db.get(Service, req.service_id)).name


async def issue_invoice(db, actor: Actor | None, req: ServiceRequest, *, base_amount: Decimal, tax_rate: Decimal,
                        description: str, trigger: str = "manual", due_days: int = INVOICE_TERMS_DAYS) -> Invoice:
    if actor is not None:
        ensure_commercial(actor, req)
    base = money(base_amount)
    if base <= 0:
        raise InvalidInput("Invoice amount must be positive.")
    org = await db.get(Organisation, req.org_id)
    tax = money(base * tax_rate / 100)
    intra_state = (org.state_code or settings.firm_state_code) == settings.firm_state_code
    cgst = sgst = igst = Decimal("0.00")
    if intra_state:
        cgst = money(tax / 2)
        sgst = tax - cgst
    else:
        igst = tax
    today = date.today()
    inv = Invoice(firm_id=req.firm_id, number=await next_invoice_number(db, req.firm_id, today), request_id=req.id,
                  org_id=req.org_id, description=description, invoice_date=today,
                  due_date=today + timedelta(days=due_days), base_amount=base, tax_rate=tax_rate, cgst=cgst,
                  sgst=sgst, igst=igst, total=base + tax, status=InvoiceStatus.ISSUED, trigger=trigger,
                  created_by_id=actor.id if actor else None)
    db.add(inv)
    await db.flush()
    await activity.record(db, actor, "invoice.issued", f"Invoice {inv.number} issued for {inv.total}",
                          request=req, entity="invoice", entity_id=inv.id, customer_visible=True,
                          firm_id=req.firm_id)
    await activity.notify_customer(db, req, f"Invoice {inv.number} for {req.number}",
                                   f"Amount {inv.total}, due {inv.due_date:%d %b %Y}.")
    await refresh_payment_status(db, req)
    return inv


async def issue_stage_invoice(db, req: ServiceRequest, version: ServiceVersion, stage: str) -> Invoice | None:
    """Auto-issue the invoice configured for this stage, once."""
    if version.payment_stage != stage:
        return None
    existing = (await db.execute(
        select(func.count()).select_from(Invoice)
        .where(Invoice.request_id == req.id, Invoice.trigger == stage, Invoice.status != InvoiceStatus.CANCELLED)
    )).scalar_one()
    if existing:
        return None
    base = None
    if version.requires_estimate:
        est = await latest_estimate(db, req.id)
        if est and est.status == EstimateStatus.APPROVED:
            base = est.amount - est.discount
    elif version.base_fee is not None:
        base = version.base_fee
    if base is None:
        return None  # priced later by finance
    label = {"advance": "Advance", "before_delivery": "Professional fees", "after_delivery": "Professional fees"}
    return await issue_invoice(db, None, req, base_amount=base, tax_rate=version.tax_rate,
                               description=f"{label.get(stage, 'Fees')} – {await _service_name(db, req)}",
                               trigger=stage)


async def waive_invoice(db, actor: Actor, inv: Invoice, reason: str) -> None:
    ensure_finance(actor)
    if inv.status in {InvoiceStatus.PAID, InvoiceStatus.CANCELLED, InvoiceStatus.WAIVED}:
        raise DomainError("This invoice can no longer be waived.")
    if not reason:
        raise InvalidInput("A reason is required to waive an invoice.")
    inv.status = InvoiceStatus.WAIVED
    req = await db.get(ServiceRequest, inv.request_id)
    await activity.record(db, actor, "invoice.waived", f"Invoice {inv.number} waived: {reason}", request=req,
                          entity="invoice", entity_id=inv.id)
    await refresh_payment_status(db, req)
    await maybe_close(db, req)


# --------------------------------------------------------------------------- payments

async def submit_payment_proof(db, actor: Actor, inv: Invoice, *, amount: Decimal, paid_on: date, mode: str,
                               reference: str | None, proof_attachment_id: uuid.UUID | None) -> Payment:
    req = await db.get(ServiceRequest, inv.request_id)
    ensure_customer_of(actor, req)
    _check_payable(inv, amount)
    p = Payment(invoice_id=inv.id, amount=money(amount), paid_on=paid_on, mode=mode, reference=reference,
                proof_attachment_id=proof_attachment_id, status=PaymentRecordStatus.SUBMITTED,
                submitted_by_id=actor.id)
    db.add(p)
    await db.flush()
    await activity.record(db, actor, "payment.submitted", f"Payment proof of {p.amount} submitted for {inv.number}",
                          request=req, entity="payment", entity_id=p.id, customer_visible=True)
    await activity.notify_staff(db, await finance_user_ids(db, req.firm_id), req,
                                f"Payment proof received for {inv.number}", f"{p.amount} via {mode}")
    return p


async def record_payment(db, actor: Actor, inv: Invoice, *, amount: Decimal, paid_on: date, mode: str,
                         reference: str | None) -> Payment:
    """Finance records a payment received outside the portal; verified immediately."""
    ensure_finance(actor)
    _check_payable(inv, amount)
    p = Payment(invoice_id=inv.id, amount=money(amount), paid_on=paid_on, mode=mode, reference=reference,
                status=PaymentRecordStatus.SUBMITTED, submitted_by_id=actor.id)
    db.add(p)
    await db.flush()
    await verify_payment(db, actor, p, approve=True, note="Recorded by finance")
    return p


def _check_payable(inv: Invoice, amount: Decimal) -> None:
    if inv.status not in {InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID}:
        raise DomainError("This invoice is not open for payment.")
    if amount <= 0 or money(amount) > inv.total - inv.amount_paid:
        raise InvalidInput(f"Amount must be between 0.01 and the outstanding {inv.total - inv.amount_paid}.")


async def verify_payment(db, actor: Actor, p: Payment, *, approve: bool, note: str | None) -> None:
    ensure_finance(actor)
    if p.status != PaymentRecordStatus.SUBMITTED:
        raise DomainError("This payment has already been processed.")
    inv = await db.get(Invoice, p.invoice_id, with_for_update=True)
    req = await db.get(ServiceRequest, inv.request_id)
    p.verified_by_id = actor.id
    p.verified_at = utcnow()
    p.note = note
    if approve:
        if p.amount > inv.total - inv.amount_paid:
            raise DomainError("Payment exceeds the outstanding amount on the invoice.")
        p.status = PaymentRecordStatus.VERIFIED
        inv.amount_paid = inv.amount_paid + p.amount
        inv.status = InvoiceStatus.PAID if inv.amount_paid >= inv.total else InvoiceStatus.PARTIALLY_PAID
        summary = f"Payment of {p.amount} for {inv.number} verified"
    else:
        if not note:
            raise InvalidInput("Tell the customer why the payment proof was rejected.")
        p.status = PaymentRecordStatus.REJECTED
        summary = f"Payment proof for {inv.number} rejected: {note}"
    await activity.record(db, actor, "payment.verified" if approve else "payment.rejected", summary, request=req,
                          entity="payment", entity_id=p.id, customer_visible=True)
    await activity.notify_customer(db, req, summary)
    if req.assignee_id:
        await activity.notify_staff(db, [req.assignee_id], req, summary)
    await refresh_payment_status(db, req)
    await maybe_close(db, req)


async def refresh_payment_status(db, req: ServiceRequest) -> None:
    await db.flush()
    invoices = (await db.execute(
        select(Invoice).where(Invoice.request_id == req.id, Invoice.status != InvoiceStatus.CANCELLED)
    )).scalars().all()
    version = await db.get(ServiceVersion, req.service_version_id)
    if not invoices:
        req.payment_status = (PaymentStatus.NOT_REQUIRED if version.payment_stage == PaymentStage.NONE
                              else PaymentStatus.NOT_REQUESTED)
        return
    if all(i.status == InvoiceStatus.WAIVED for i in invoices):
        req.payment_status = PaymentStatus.WAIVED
    elif all(i.status in {InvoiceStatus.PAID, InvoiceStatus.WAIVED} for i in invoices):
        req.payment_status = PaymentStatus.PAID
    elif any(i.amount_paid > 0 for i in invoices):
        req.payment_status = PaymentStatus.PARTIALLY_PAID
    else:
        req.payment_status = PaymentStatus.PENDING


async def maybe_close(db, req: ServiceRequest) -> None:
    """A delivered request closes once nothing is owed."""
    if req.status == RequestStatus.DELIVERED and req.payment_status in SETTLED:
        req.status = RequestStatus.CLOSED
        req.closed_at = utcnow()
        await activity.record(db, None, "request.closed", "Request closed", request=req, customer_visible=True)


async def get_invoice(db, actor: Actor, invoice_id: uuid.UUID) -> Invoice:
    from app.services.access import can_view
    inv = await db.get(Invoice, invoice_id)
    if inv is None:
        raise NotFound("Invoice not found.")
    req = await db.get(ServiceRequest, inv.request_id)
    if not can_view(actor, req):
        raise NotFound("Invoice not found.")
    return inv
