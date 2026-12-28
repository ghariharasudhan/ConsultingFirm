"""Service request lifecycle. Every change is an explicit command that checks who may do it
and whether the request is in the right state, then writes the audit trail in the same transaction."""

import uuid
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.core.errors import DomainError, Forbidden, InvalidInput, NotFound
from app.models import (
    Customer, DocumentType, Payment, RequestDocument, RequestDocumentFile, RequestDocumentType, Service, ServiceDocument,
    ServiceRequest, ServiceStep, Status, StatusChange, StoredFile, TeamMember, Ticket, TicketMessage, User, WorkItem, WorkItemFile,
)
from app.services import audit, permissions as P
from app.services import statuses as S
from app.services.actor import Actor
from app.services.counters import next_request_number
from app.services.doctypes import for_service_documents

DOC_TYPES = ["Working paper", "Draft", "Final document", "Acknowledgement", "Other"]
PAY_MODES = {"bank_transfer": "Bank transfer (UTR)", "cheque": "Cheque", "upi": "UPI"}


# ---------------------------------------------------------------- reading state

async def current_payment(db: AsyncSession, req: ServiceRequest) -> Payment | None:
    """The open payment of the payment status the request is in, if Finance has requested it."""
    stage = S.PAYMENT_STAGE.get(req.status_code)
    if not stage:
        return None
    return (await db.execute(
        select(Payment).where(Payment.request_id == req.id, Payment.stage == stage, Payment.state != "confirmed")
        .order_by(Payment.requested_at.desc()).limit(1)
    )).scalar_one_or_none()


async def asked_customer(db: AsyncSession, request_ids: list[uuid.UUID]) -> set[uuid.UUID]:
    """The requests still at Submitted with a ticket the customer has not answered. They keep their status but wait for the
    customer. (From Work In Progress on, the agent chooses to wait, which moves the request to Client Inputs.)"""
    return set((await db.execute(
        select(Ticket.request_id).join(ServiceRequest, ServiceRequest.id == Ticket.request_id)
        .where(Ticket.request_id.in_(request_ids), ServiceRequest.status_code == S.SUBMITTED, Ticket.kind == "external",
               Ticket.state == "pending_customer"))).scalars())


def pending_with(req: ServiceRequest, status: Status, payment: Payment | None, asked: bool) -> str:
    """Who the request is waiting for: agent | finance | customer | reviewer | third_party | none.
    `asked` comes from asked_customer()."""
    code = req.status_code
    if code in S.CLOSED:
        return "none"
    if code == S.SUBMITTED and asked:
        return "customer"
    if code in S.PAYMENT_STAGE:
        return "customer" if payment and payment.state == "requested" else "finance"
    if code == S.REVIEW:
        return "reviewer"
    if status.kind == "agent":
        return status.pending_with or "agent"
    return "agent"


def sla_stopped(req: ServiceRequest) -> bool:
    return req.delivered_at is not None or req.status_code in S.CLOSED


async def refresh_sla(db: AsyncSession, req: ServiceRequest, now: datetime | None = None) -> None:
    """Pause the SLA clock while the request waits on the customer, a payment or a third party; stop it at delivery."""
    now = now or utcnow()
    status = await db.get(Status, req.status_code)
    pend = pending_with(req, status, await current_payment(db, req), req.id in await asked_customer(db, [req.id]))
    paused = sla_stopped(req) or status.pauses_sla or pend in {"customer", "third_party"}
    if paused and req.sla_paused_at is None:
        req.sla_paused_at = now
    elif not paused and req.sla_paused_at is not None:
        req.sla_paused_seconds += int((now - req.sla_paused_at).total_seconds())
        req.sla_paused_at = None


def sla_view(req: ServiceRequest, now: datetime | None = None) -> dict:
    if req.submitted_at is None:
        return {"state": "none"}
    now = now or utcnow()
    paused_s = req.sla_paused_seconds + (int((now - req.sla_paused_at).total_seconds()) if req.sla_paused_at else 0)
    due = req.submitted_at + timedelta(days=req.turnaround_days, seconds=paused_s)
    if sla_stopped(req):
        end = req.delivered_at or req.closed_at or now
        return {"state": "met" if end <= due else "missed", "due_at": due, "paused": False, "stopped": True}
    hours_left = (due - now).total_seconds() / 3600
    state = "breached" if hours_left < 0 else "at_risk" if hours_left < 24 else "on_track"
    return {"state": state, "due_at": due, "hours_left": round(hours_left, 1), "paused": req.sla_paused_at is not None,
            "stopped": False}


# ---------------------------------------------------------------- access

def staff_can_view(actor: Actor, req: ServiceRequest) -> bool:
    if not actor.is_staff:
        return False
    if actor.can(P.VIEW_ALL) or actor.can(P.PAYMENTS) or actor.can(P.REVIEW):
        return True
    return actor.can(P.WORK) and req.team_id in actor.team_ids


def ensure_agent(actor: Actor, req: ServiceRequest) -> None:
    """The caller is the agent the request is allocated to."""
    if not (actor.can(P.WORK) and req.team_id in actor.team_ids):
        raise Forbidden("Only the service team works on this request.")
    if req.assignee_id != actor.id:
        raise Forbidden("Allocate the request to yourself first.")


def ensure_status(req: ServiceRequest, *codes: str) -> None:
    if req.status_code not in codes:
        raise DomainError("The request is not at a stage where this can be done. Refresh and try again.",
                          code="wrong_status")


async def load_for_staff(db: AsyncSession, actor: Actor, request_id: uuid.UUID, *, lock: bool = False) -> ServiceRequest:
    q = select(ServiceRequest).where(ServiceRequest.id == request_id)
    if lock:
        q = q.with_for_update()
    req = (await db.execute(q)).scalar_one_or_none()
    if req is None or not staff_can_view(actor, req):
        raise NotFound("Request not found.")
    return req


async def load_for_customer(db: AsyncSession, actor: Actor, request_id: uuid.UUID, *, lock: bool = False) -> ServiceRequest:
    q = select(ServiceRequest).where(ServiceRequest.id == request_id)
    if lock:
        q = q.with_for_update()
    req = (await db.execute(q)).scalar_one_or_none()
    if req is None or not actor.is_customer or req.customer_id not in actor.customer_ids:
        raise NotFound("Request not found.")
    return req


# ---------------------------------------------------------------- moving status

async def move(db: AsyncSession, actor: Actor | None, req: ServiceRequest, to_code: str, note: str | None = None) -> None:
    statuses = await S.all_statuses(db)
    old, new = statuses[req.status_code], statuses[to_code]
    now = utcnow()
    req.status_code = to_code
    if to_code in S.CLOSED:
        req.closed_at = now
    db.add(StatusChange(request_id=req.id, from_code=old.code, to_code=to_code, note=note, actor_id=actor.id if actor else None,
                        at=now))
    await db.flush()
    await refresh_sla(db, req, now)
    audit.record(db, actor, "status", f"{old.name} → {new.name}" + (f" · {note}" if note else ""), request_id=req.id)
    if old.customer_label != new.customer_label:
        audit.record(db, actor, "customer_status", new.customer_label, request_id=req.id, customer_visible=True)


# ---------------------------------------------------------------- creating a request

async def create_request(db: AsyncSession, *, customer: Customer, service: Service, created_by: User,
                         answers: list[dict], urgency: str | None, note: str | None,
                         source: str | None = None) -> ServiceRequest:
    """A new request, already Submitted: it lands in the service team's queue and the SLA clock starts."""
    if not service.deployed:
        raise InvalidInput("This service is not available right now.")
    now = utcnow()
    req = ServiceRequest(
        number=await next_request_number(db, now.date()), customer_id=customer.id, service_id=service.id,
        team_id=service.team_id, status_code=S.SUBMITTED, created_by_id=created_by.id, source=source, service_name=service.name,
        uses_estimate=service.uses_estimate, uses_advance=service.uses_advance,
        uses_review=service.uses_review, uses_pre_delivery=service.uses_pre_delivery, uses_final=service.uses_final,
        turnaround_days=service.turnaround_days, answers=answers, urgency=urgency, note=note, submitted_at=now)
    db.add(req)
    await db.flush()
    accepted = await for_service_documents(db, service.id)
    for d in (await db.execute(select(ServiceDocument).where(ServiceDocument.service_id == service.id)
                               .order_by(ServiceDocument.sort))).scalars():
        doc = RequestDocument(request_id=req.id, name=d.name, explanation=d.explanation, required=d.required, sort=d.sort)
        db.add(doc)
        await db.flush()
        db.add_all(RequestDocumentType(document_id=doc.id, document_type_id=t.id, sort=n) for n, t in enumerate(accepted[d.id]))
    for s in (await db.execute(select(ServiceStep).where(ServiceStep.service_id == service.id)
                               .order_by(ServiceStep.sort))).scalars():
        db.add(WorkItem(request_id=req.id, name=s.name, sort=s.sort,
                        checklist=[{"label": c, "done": False} for c in (s.checklist or [])]))
    db.add(StatusChange(request_id=req.id, from_code=None, to_code=S.SUBMITTED, actor_id=created_by.id, at=now))
    await db.flush()
    return req


async def attach_document_file(db: AsyncSession, document: RequestDocument, file: StoredFile,
                               document_type: DocumentType) -> None:
    db.add(RequestDocumentFile(document_id=document.id, file_id=file.id, document_type_id=document_type.id))
    # A new or corrected file has to be checked. After intake the agent no longer reviews, so a reviewed one stays so.
    req = await db.get(ServiceRequest, document.request_id)
    if document.review_state == "issue" or req.status_code == S.SUBMITTED:
        document.review_state, document.reviewed_by_id, document.reviewed_at = "pending", None, None
    if req.status_code == S.SUBMITTED:
        # The file answers what we asked about this document.
        for t in (await db.execute(select(Ticket).where(Ticket.document_id == document.id, Ticket.kind == "external",
                                                        Ticket.state == "pending_customer"))).scalars():
            t.state, t.updated_at = "pending_agent", utcnow()
    await db.flush()
    await refresh_sla(db, req)


# ---------------------------------------------------------------- agent: intake

async def allocate(db: AsyncSession, actor: Actor, req: ServiceRequest, assignee_id: uuid.UUID | None) -> None:
    if req.status_code in S.CLOSED:
        raise DomainError("This request is closed.", code="wrong_status")
    target = assignee_id or actor.id
    is_lead = req.team_id in actor.lead_team_ids or actor.can(P.VIEW_ALL)
    if target == actor.id:
        if not (actor.can(P.WORK) and req.team_id in actor.team_ids):
            raise Forbidden("Only the service team works on this request.")
        if req.assignee_id not in (None, actor.id) and not is_lead:
            raise DomainError("This request is already allocated to someone else.", code="already_allocated")
    elif not is_lead:
        raise Forbidden("Only the team lead can allocate to someone else.")
    member = (await db.execute(select(TeamMember).where(TeamMember.team_id == req.team_id,
                                                        TeamMember.user_id == target))).scalar_one_or_none()
    if member is None:
        raise InvalidInput("That person is not in the service team.")
    user = await db.get(User, target)
    req.assignee_id = target
    audit.record(db, actor, "allocate", f"Allocated to {user.full_name}", request_id=req.id)


async def received_ids(db: AsyncSession, req: ServiceRequest) -> set[uuid.UUID]:
    """The request's documents that have at least one file."""
    return set((await db.execute(select(RequestDocumentFile.document_id).join(
        RequestDocument, RequestDocument.id == RequestDocumentFile.document_id).where(RequestDocument.request_id == req.id))).scalars())


async def review_document(db: AsyncSession, actor: Actor, req: ServiceRequest, doc: RequestDocument, state: str) -> None:
    ensure_agent(actor, req)
    ensure_status(req, S.SUBMITTED)
    if state not in {"reviewed", "pending"}:
        raise InvalidInput("Unknown document state.")
    if state == "reviewed" and doc.id not in await received_ids(db, req):
        raise DomainError(f"{doc.name} has not been received yet, so there is nothing to review.", code="not_received")
    doc.review_state = state
    doc.reviewed_by_id, doc.reviewed_at = (actor.id, utcnow()) if state == "reviewed" else (None, None)
    audit.record(db, actor, "document", f"{doc.name}: {'reviewed' if state == 'reviewed' else 'marked not reviewed'}",
                 request_id=req.id)


async def documents_done(db: AsyncSession, actor: Actor, req: ServiceRequest) -> None:
    """Every required document received, and everything received checked: move to the first payment status or
    straight to work. Optional documents the customer did not send don't hold the request up."""
    ensure_agent(actor, req)
    ensure_status(req, S.SUBMITTED)
    docs = (await db.execute(select(RequestDocument).where(RequestDocument.request_id == req.id))).scalars().all()
    received = await received_ids(db, req)
    if missing := [d.name for d in docs if d.required and d.id not in received]:
        raise DomainError(f"Not received yet: {', '.join(missing)}.", code="documents_missing")
    if any(d.review_state == "issue" for d in docs):
        raise DomainError("A document still has an open issue.", code="documents_pending")
    if any(d.review_state != "reviewed" for d in docs if d.id in received):
        raise DomainError("Mark every document you received Reviewed first.", code="documents_pending")
    to = S.ESTIMATE if req.uses_estimate else S.ADVANCE if req.uses_advance else S.IN_PROGRESS
    await move(db, actor, req, to, "documents reviewed")


async def cancel(db: AsyncSession, actor: Actor, req: ServiceRequest, reason: str) -> None:
    ensure_agent(actor, req)
    ensure_status(req, *S.CANCELLABLE)
    await move(db, actor, req, S.CANCELLED, reason)


# ---------------------------------------------------------------- payments

def ensure_finance(actor: Actor) -> None:
    if not actor.can(P.PAYMENTS):
        raise Forbidden("Only Finance handles payments.")


async def request_payment(db: AsyncSession, actor: Actor, req: ServiceRequest, amount: Decimal, note: str | None) -> Payment:
    ensure_finance(actor)
    stage = S.PAYMENT_STAGE.get(req.status_code)
    if not stage:
        raise DomainError("The request is not waiting for a payment.", code="wrong_status")
    if await current_payment(db, req):
        raise DomainError("An amount has already been sent to the customer.", code="already_requested")
    if amount <= 0:
        raise InvalidInput("Enter an amount above zero.")
    p = Payment(request_id=req.id, stage=stage, amount=amount, note=note, state="requested", requested_by_id=actor.id,
                requested_at=utcnow())
    db.add(p)
    await db.flush()
    await refresh_sla(db, req)
    what = "Estimate sent for approval" if stage == "estimate" else "Payment Requested"
    audit.record(db, actor, "payment", f"{what} ₹{amount:,.2f}", request_id=req.id, customer_visible=True)
    return p


async def report_payment(db: AsyncSession, actor: Actor, req: ServiceRequest, *, mode: str, reference: str,
                         paid_on: date, proof: StoredFile | None, how: str | None = None) -> Payment:
    """The customer records how they paid. `how` is set when Finance records it for them (they told us by phone, ...)."""
    p = await current_payment(db, req)
    if p is None or p.stage == "estimate" or p.state != "requested":
        raise DomainError("There is no payment waiting for you on this request.", code="wrong_status")
    if mode not in PAY_MODES:
        raise InvalidInput("Choose how you paid.")
    if not reference.strip():
        raise InvalidInput("Enter the UTR, cheque or UPI reference.")
    if paid_on > utcnow().astimezone(UTC).date() + timedelta(days=1):
        raise InvalidInput("The payment date cannot be in the future.")
    p.state, p.mode, p.reference, p.paid_on = "reported", mode, reference.strip(), paid_on
    p.proof_file_id = proof.id if proof else None
    p.reported_by_id, p.reported_at, p.returned_note = actor.id, utcnow(), None
    await refresh_sla(db, req)
    audit.record(db, actor, "payment", f"Payment Made · {PAY_MODES[mode]} {p.reference}" + (f" · told us by {how}" if how else ""), request_id=req.id,
                 customer_visible=True)
    return p


async def confirm_payment(db: AsyncSession, actor: Actor, req: ServiceRequest) -> Payment:
    ensure_finance(actor)
    p = await current_payment(db, req)
    if p is None or p.state != "reported":
        raise DomainError("The customer has not recorded this payment yet.", code="wrong_status")
    p.state, p.confirmed_by_id, p.confirmed_at = "confirmed", actor.id, utcnow()
    audit.record(db, actor, "payment", f"Payment confirmed ₹{p.amount:,.2f}", request_id=req.id, customer_visible=True)
    await move(db, actor, req, S.COMPLETED if req.status_code == S.FINAL_PAYMENT else S.IN_PROGRESS, "payment confirmed")
    return p


async def record_payment(db: AsyncSession, actor: Actor, req: ServiceRequest, *, mode: str, reference: str, paid_on: date,
                         proof: StoredFile | None, how: str) -> Payment:
    """Finance found the payment in the bank and the customer told us outside the portal: record and confirm in one go."""
    ensure_finance(actor)
    p = await report_payment(db, actor, req, mode=mode, reference=reference, paid_on=paid_on, proof=proof, how=how)
    await confirm_payment(db, actor, req)
    return p


async def approve_estimate(db: AsyncSession, actor: Actor, req: ServiceRequest, how: str | None = None) -> Payment:
    """The customer accepts the estimated amount. No money moves here: an advance, if the service takes one, comes next.
    `how` is set when Finance records an approval the customer gave outside the portal."""
    if how:
        ensure_finance(actor)
    ensure_status(req, S.ESTIMATE)
    p = await current_payment(db, req)
    if p is None:
        raise DomainError("There is no estimate waiting for you on this request.", code="wrong_status")
    p.state, p.confirmed_by_id, p.confirmed_at = "confirmed", actor.id, utcnow()
    audit.record(db, actor, "payment", f"Estimate approved ₹{p.amount:,.2f}" + (f" · told us by {how}" if how else ""), request_id=req.id, customer_visible=True)
    await move(db, actor, req, S.ADVANCE if req.uses_advance else S.IN_PROGRESS, "estimate approved")
    return p


async def return_payment(db: AsyncSession, actor: Actor, req: ServiceRequest, note: str) -> None:
    """Finance could not find the payment: it goes back to the customer."""
    ensure_finance(actor)
    p = await current_payment(db, req)
    if p is None or p.state != "reported":
        raise DomainError("The customer has not recorded this payment yet.", code="wrong_status")
    p.state, p.returned_note = "requested", note
    await refresh_sla(db, req)
    audit.record(db, actor, "payment", f"Payment not found: {note}", request_id=req.id, customer_visible=True)


# ---------------------------------------------------------------- work items

def ensure_work(actor: Actor, req: ServiceRequest) -> None:
    ensure_agent(actor, req)
    ensure_status(req, S.IN_PROGRESS)


def ensure_item_editable(item: WorkItem) -> None:
    if item.state not in {"open", "changes"}:
        raise DomainError("Reopen the work item to change it.", code="item_locked")


async def item_for(db: AsyncSession, req: ServiceRequest, item_id: uuid.UUID) -> WorkItem:
    item = await db.get(WorkItem, item_id)
    if item is None or item.request_id != req.id:
        raise NotFound("Work item not found.")
    return item


async def complete_item(db: AsyncSession, actor: Actor, req: ServiceRequest, item: WorkItem) -> None:
    ensure_work(actor, req)
    ensure_item_editable(item)
    if any(not c.get("done") for c in item.checklist or []):
        raise DomainError("Tick every checklist item first.", code="checklist_open")
    item.state, item.completed_by_id, item.completed_at = "complete", actor.id, utcnow()
    audit.record(db, actor, "work_item", f"Work item {item.name} marked complete", request_id=req.id)


async def reopen_item(db: AsyncSession, actor: Actor, req: ServiceRequest, item: WorkItem) -> None:
    ensure_work(actor, req)
    if item.state != "complete":
        raise DomainError("Only a completed item that is not in review can be reopened.", code="item_locked")
    item.state, item.completed_by_id, item.completed_at = "open", None, None
    audit.record(db, actor, "work_item", f"Work item {item.name} reopened", request_id=req.id)


async def change_status(db: AsyncSession, actor: Actor, req: ServiceRequest, to_code: str, note: str | None) -> None:
    """The agent's manual moves: Work In Progress <-> agent statuses."""
    ensure_agent(actor, req)
    statuses = await S.all_statuses(db)
    cur, to = statuses[req.status_code], statuses.get(to_code)
    if to is None or not to.is_active:
        raise InvalidInput("Unknown status.")
    from_ok = cur.code == S.IN_PROGRESS or cur.kind == "agent"
    to_ok = to.code == S.IN_PROGRESS or to.kind == "agent"
    if not (from_ok and to_ok) or to.code == cur.code:
        raise DomainError(f"You cannot move from {cur.name} to {to.name} here.", code="wrong_status")
    if cur.code == S.CLIENT_INPUTS and to.code != S.CLIENT_INPUTS:
        for t in (await db.execute(select(Ticket).where(Ticket.request_id == req.id, Ticket.waiting_for_customer.is_(True)))).scalars():
            t.waiting_for_customer = False
    await move(db, actor, req, to.code, note)


async def send_for_review(db: AsyncSession, actor: Actor, req: ServiceRequest, item_ids: list[uuid.UUID]) -> None:
    ensure_work(actor, req)
    if not req.uses_review:
        raise DomainError("This service has no review step.", code="no_review")
    items = [await item_for(db, req, i) for i in item_ids]
    if not items:
        raise InvalidInput("Pick at least one completed work item.")
    if any(i.state != "complete" for i in items):
        raise DomainError("Only completed work items can go for review.", code="item_not_complete")
    # Approved items are locked, so if this is the last of the work there must be something to deliver.
    unsent = (await db.execute(select(func.count()).select_from(WorkItem).where(
        WorkItem.request_id == req.id, WorkItem.state != "approved", WorkItem.id.not_in(item_ids)))).scalar()
    files = (await db.execute(select(func.count()).select_from(WorkItemFile).join(WorkItem, WorkItem.id == WorkItemFile.work_item_id)
                              .where(WorkItem.request_id == req.id))).scalar()
    if not unsent and not files:
        raise DomainError("There is no file for the customer yet. Reopen a work item and add it before the review.",
                          code="no_files")
    for i in items:
        i.state = "review"
    await move(db, actor, req, S.REVIEW, f"{len(items)} work item{'s' if len(items) > 1 else ''}")


def ensure_reviewer(actor: Actor, req: ServiceRequest) -> None:
    if not actor.can(P.REVIEW):
        raise Forbidden("Only reviewers can do this.")
    if req.assignee_id == actor.id:
        raise Forbidden("You cannot review your own work.")


async def decide_item(db: AsyncSession, actor: Actor, req: ServiceRequest, item: WorkItem, approve: bool,
                      comment: str | None) -> Ticket | None:
    ensure_reviewer(actor, req)
    ensure_status(req, S.REVIEW)
    if item.state != "review":
        raise DomainError("This work item is not in review.", code="item_not_in_review")
    if approve:
        item.state = "approved"
        audit.record(db, actor, "review", f"Approved: {item.name}", request_id=req.id)
        return None
    if not (comment or "").strip():
        raise InvalidInput("Say what needs to change.")
    item.state = "changes"
    audit.record(db, actor, "review", f"Changes requested: {item.name}", request_id=req.id)
    return await open_ticket(db, actor, req, kind="internal", subject=f"Review: {item.name}", body=comment.strip(),
                             work_item_id=item.id)


async def finish_review(db: AsyncSession, actor: Actor, req: ServiceRequest) -> None:
    ensure_reviewer(actor, req)
    ensure_status(req, S.REVIEW)
    items = (await db.execute(select(WorkItem).where(WorkItem.request_id == req.id))).scalars().all()
    if any(i.state == "review" for i in items):
        raise DomainError("Approve or comment on every work item in review first.", code="review_open")
    approved = sum(i.state == "approved" for i in items)
    changes = sum(i.state == "changes" for i in items)
    await move(db, actor, req, S.IN_PROGRESS, f"{approved} approved, {changes} change{'s' if changes != 1 else ''} requested")


def work_ready(req: ServiceRequest, items: list[WorkItem]) -> bool:
    done = {"approved"} if req.uses_review else {"complete", "approved"}
    return bool(items) and all(i.state in done for i in items)


async def request_pre_delivery(db: AsyncSession, actor: Actor, req: ServiceRequest) -> None:
    ensure_work(actor, req)
    if not req.uses_pre_delivery:
        raise DomainError("This service has no pre-delivery payment.", code="no_pre_delivery")
    if await _paid(db, req, "pre_delivery"):
        raise DomainError("The pre-delivery payment is already confirmed.", code="already_paid")
    items = (await db.execute(select(WorkItem).where(WorkItem.request_id == req.id))).scalars().all()
    if not work_ready(req, items):
        raise DomainError("Finish the work first.", code="work_open")
    await move(db, actor, req, S.PRE_DELIVERY)


async def _paid(db: AsyncSession, req: ServiceRequest, stage: str) -> bool:
    return bool((await db.execute(select(func.count()).select_from(Payment).where(
        Payment.request_id == req.id, Payment.stage == stage, Payment.state == "confirmed"))).scalar())


async def deliver(db: AsyncSession, actor: Actor, req: ServiceRequest, file_ids: list[uuid.UUID], message: str) -> None:
    ensure_work(actor, req)
    items = (await db.execute(select(WorkItem).where(WorkItem.request_id == req.id))).scalars().all()
    if not work_ready(req, items):
        raise DomainError("Every work item must be approved before delivery." if req.uses_review
                          else "Every work item must be complete before delivery.", code="work_open")
    if req.uses_pre_delivery and not await _paid(db, req, "pre_delivery"):
        raise DomainError("The pre-delivery payment must be confirmed first.", code="payment_due")
    if not file_ids:
        raise InvalidInput("Pick at least one file for the customer.")
    links = (await db.execute(select(WorkItemFile).join(WorkItem, WorkItem.id == WorkItemFile.work_item_id)
                              .where(WorkItem.request_id == req.id, WorkItemFile.id.in_(file_ids)))).scalars().all()
    if len(links) != len(set(file_ids)):
        raise InvalidInput("Some files do not belong to this request.")
    for link in links:
        link.delivered = True
        (await db.get(StoredFile, link.file_id)).customer_visible = True
    req.delivered_at, req.delivery_message = utcnow(), message.strip() or None
    audit.record(db, actor, "deliver", f"Delivered {len(links)} file{'s' if len(links) > 1 else ''}", request_id=req.id,
                 customer_visible=True)
    await move(db, actor, req, S.FINAL_PAYMENT if req.uses_final else S.COMPLETED)


# ---------------------------------------------------------------- tickets

async def _next_ticket_number(db: AsyncSession, req: ServiceRequest) -> str:
    n = (await db.execute(select(func.count()).select_from(Ticket).where(Ticket.request_id == req.id))).scalar()
    return f"T-{n + 1:03d}"


def _staff_side(actor: Actor, req: ServiceRequest) -> str:
    return "reviewer" if actor.can(P.REVIEW) and req.assignee_id != actor.id else "agent"


async def open_ticket(db: AsyncSession, actor: Actor, req: ServiceRequest, *, kind: str, subject: str, body: str,
                      document_id: uuid.UUID | None = None, work_item_id: uuid.UUID | None = None,
                      wait: bool = False, file: StoredFile | None = None) -> Ticket:
    if req.status_code in S.CLOSED:
        raise DomainError("This request is closed.", code="wrong_status")
    if kind not in {"external", "internal"}:
        raise InvalidInput("Choose external or internal.")
    side = _staff_side(actor, req)
    if side == "agent":
        ensure_agent(actor, req)
    if not subject.strip() or not body.strip():
        raise InvalidInput("Enter a subject and a message.")
    if document_id:
        doc = await db.get(RequestDocument, document_id)
        if doc is None or doc.request_id != req.id:
            raise NotFound("Document not found.")
        if kind == "external" and req.status_code == S.SUBMITTED:
            doc.review_state = "issue"
    if work_item_id and (await item_for(db, req, work_item_id)) is None:
        raise NotFound("Work item not found.")
    now = utcnow()
    state = "pending_customer" if kind == "external" else ("pending_agent" if side == "reviewer" else "pending_reviewer")
    t = Ticket(request_id=req.id, number=await _next_ticket_number(db, req), subject=subject.strip()[:200], kind=kind,
               state=state, document_id=document_id, work_item_id=work_item_id, raised_by_id=actor.id, created_at=now,
               updated_at=now)
    db.add(t)
    await db.flush()
    db.add(TicketMessage(ticket_id=t.id, author_id=actor.id, body=body.strip(), file_id=file.id if file else None,
                         created_at=now))
    audit.record(db, actor, "ticket", f"{t.number} raised ({kind}): {t.subject}", request_id=req.id)
    await refresh_sla(db, req)
    if wait:
        await set_waiting(db, actor, req, t, True)
    return t


async def ticket_for(db: AsyncSession, req: ServiceRequest, ticket_id: uuid.UUID, *, customer: bool = False) -> Ticket:
    t = await db.get(Ticket, ticket_id)
    if t is None or t.request_id != req.id or (customer and t.kind != "external"):
        raise NotFound("Ticket not found.")
    return t


async def staff_reply(db: AsyncSession, actor: Actor, req: ServiceRequest, t: Ticket, body: str,
                      file: StoredFile | None) -> None:
    if t.state == "closed":
        raise DomainError("This ticket is closed.", code="ticket_closed")
    side = _staff_side(actor, req)
    if side == "agent":
        ensure_agent(actor, req)
    if not body.strip():
        raise InvalidInput("Write a message.")
    now = utcnow()
    db.add(TicketMessage(ticket_id=t.id, author_id=actor.id, body=body.strip(), file_id=file.id if file else None,
                         created_at=now))
    t.state = "pending_customer" if t.kind == "external" else ("pending_agent" if side == "reviewer" else "pending_reviewer")
    t.updated_at = now
    await db.flush()
    await refresh_sla(db, req)


async def customer_reply(db: AsyncSession, actor: Actor, req: ServiceRequest, t: Ticket, body: str,
                         file: StoredFile | None) -> None:
    if t.state == "closed":
        raise DomainError("This question is closed.", code="ticket_closed")
    if not body.strip() and file is None:
        raise InvalidInput("Write a reply or attach a file.")
    now = utcnow()
    db.add(TicketMessage(ticket_id=t.id, author_id=actor.id, body=body.strip(), file_id=file.id if file else None,
                         created_at=now))
    t.state, t.updated_at = "pending_agent", now
    audit.record(db, actor, "ticket", f"Customer replied on {t.number}", request_id=req.id)
    if t.waiting_for_customer:
        t.waiting_for_customer = False
        await _resume_if_no_wait(db, actor, req, f"customer replied on {t.number}")
    await db.flush()
    await refresh_sla(db, req)


async def _resume_if_no_wait(db: AsyncSession, actor: Actor, req: ServiceRequest, note: str) -> None:
    others = (await db.execute(select(func.count()).select_from(Ticket).where(
        Ticket.request_id == req.id, Ticket.waiting_for_customer.is_(True)))).scalar()
    if not others and req.status_code == S.CLIENT_INPUTS:
        await move(db, actor, req, S.IN_PROGRESS, note)


async def set_waiting(db: AsyncSession, actor: Actor, req: ServiceRequest, t: Ticket, on: bool) -> None:
    """An external ticket marked 'waiting for customer' moves the request to Client Inputs (SLA pauses)."""
    ensure_agent(actor, req)
    if t.kind != "external" or t.state == "closed":
        raise DomainError("Only an open customer ticket can wait for the customer.", code="ticket_closed")
    ensure_status(req, S.IN_PROGRESS, S.CLIENT_INPUTS)
    t.waiting_for_customer = on
    await db.flush()
    if on and req.status_code == S.IN_PROGRESS:
        await move(db, actor, req, S.CLIENT_INPUTS, f"{t.number} waiting for customer")
    elif not on:
        await _resume_if_no_wait(db, actor, req, f"{t.number} no longer waiting")


async def close_ticket(db: AsyncSession, actor: Actor, req: ServiceRequest, t: Ticket) -> None:
    if _staff_side(actor, req) == "agent":
        ensure_agent(actor, req)
    if t.state == "closed":
        return
    t.state, t.closed_at, t.updated_at = "closed", utcnow(), utcnow()
    audit.record(db, actor, "ticket", f"{t.number} closed", request_id=req.id)
    if t.waiting_for_customer:
        t.waiting_for_customer = False
        await _resume_if_no_wait(db, actor, req, f"{t.number} closed")
    await db.flush()
    if t.document_id and req.status_code == S.SUBMITTED:
        # The last question about the document is settled: it is no longer an issue, and is reviewed again.
        doc = await db.get(RequestDocument, t.document_id)
        still_open = (await db.execute(select(func.count()).select_from(Ticket).where(
            Ticket.document_id == doc.id, Ticket.kind == "external", Ticket.state != "closed"))).scalar()
        if doc.review_state == "issue" and not still_open:
            doc.review_state = "pending"
            await db.flush()
    await refresh_sla(db, req)
