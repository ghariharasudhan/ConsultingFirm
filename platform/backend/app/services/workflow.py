"""Service request lifecycle. Every state change is an explicit command that
checks permission and business gates, then writes the audit trail and
notifications in the same transaction."""

import uuid
from datetime import date, timedelta
from typing import BinaryIO

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.core.errors import DomainError, Forbidden, InvalidInput, NotFound
from app.core.storage import check_content_type, get_storage
from app.models import (
    Attachment, Deliverable, DocumentFile, InternalNote, Query, QueryMessage, RequestDocument, RequestStep,
    ReviewEvent, Service, ServiceChecklistItem, ServiceRequest, ServiceStepItem, ServiceVersion, TeamMember,
    UserRole,
)
from app.models.enums import (
    CommercialStatus, DocumentStatus, PaymentStage, PaymentStatus, QueryStatus, RequestStatus, ReviewStatus,
    StaffRole, StepStatus,
)
from app.services import activity, billing
from app.services.access import (
    ensure_customer_of, ensure_lead, ensure_reviewer, ensure_team_member, ensure_team_worker,
)
from app.services.actor import Actor
from app.services.counters import next_request_number

OPEN_STATES = {RequestStatus.SUBMITTED, RequestStatus.IN_PROGRESS}


# --------------------------------------------------------------------------- helpers

async def _version(db, req: ServiceRequest) -> ServiceVersion:
    return await db.get(ServiceVersion, req.service_version_id)


async def steps_of(db, request_id: uuid.UUID) -> list[RequestStep]:
    return list((await db.execute(
        select(RequestStep).where(RequestStep.request_id == request_id).order_by(RequestStep.sort)
    )).scalars())


async def documents_of(db, request_id: uuid.UUID) -> list[RequestDocument]:
    return list((await db.execute(
        select(RequestDocument).where(RequestDocument.request_id == request_id)
        .order_by(RequestDocument.sort, RequestDocument.created_at)
    )).scalars())


async def team_user_ids(db, team_id: uuid.UUID, role: StaffRole | None = None) -> list[uuid.UUID]:
    stmt = select(TeamMember.user_id).where(TeamMember.team_id == team_id)
    if role:
        stmt = stmt.join(UserRole, UserRole.user_id == TeamMember.user_id).where(UserRole.role == role)
    return list((await db.execute(stmt)).scalars())


def _ensure_open(req: ServiceRequest) -> None:
    if req.status not in OPEN_STATES:
        raise DomainError("This request is not open for work.")


def check_row_version(req: ServiceRequest, seen: int | None) -> None:
    if seen is not None and seen != req.row_version:
        raise DomainError("This request was changed by someone else. Refresh and try again.", code="stale")


def _bump(req: ServiceRequest) -> None:
    req.row_version = (req.row_version or 0) + 1


async def work_gate(db, req: ServiceRequest) -> str | None:
    """Reason work cannot progress past the first step, or None if it can."""
    v = await _version(db, req)
    if v.requires_estimate and req.commercial_status != CommercialStatus.ESTIMATE_APPROVED:
        return "Waiting for the customer to approve the estimate."
    if v.payment_stage == PaymentStage.ADVANCE and req.payment_status not in billing.SETTLED:
        return "Waiting for the advance payment."
    return None


async def sync_sla_pause(db, req: ServiceRequest) -> None:
    """Pause the SLA clock while we wait on the customer (open query or estimate
    awaiting approval) if the service is configured to; resume and extend due date after."""
    v = await _version(db, req)
    if not v.sla_pauses_on_query or req.due_at is None:
        return
    await db.flush()
    open_q = (await db.execute(
        select(func.count()).select_from(Query).where(Query.request_id == req.id, Query.status == QueryStatus.OPEN)
    )).scalar_one()
    waiting = open_q > 0 or req.commercial_status == CommercialStatus.ESTIMATE_SENT
    now = utcnow()
    if waiting and req.sla_paused_at is None:
        req.sla_paused_at = now
    elif not waiting and req.sla_paused_at is not None:
        req.due_at = req.due_at + (now - req.sla_paused_at)
        req.sla_paused_at = None


# --------------------------------------------------------------------------- customer

async def create_draft(db, actor: Actor, *, service_id: uuid.UUID, org_id: uuid.UUID, priority: str,
                       financial_year: str | None, period: str | None, description: str | None) -> ServiceRequest:
    if not actor.is_customer or org_id not in actor.org_ids:
        raise Forbidden("You can only raise requests for your own organisation.")
    service = await db.get(Service, service_id)
    if service is None or service.firm_id != actor.firm_id or not service.is_active or not service.current_version_id:
        raise NotFound("Service not available.")
    version = await db.get(ServiceVersion, service.current_version_id)
    if version.needs_financial_year and not financial_year:
        raise InvalidInput("Please choose the financial year this request is for.")

    req = ServiceRequest(
        firm_id=actor.firm_id, number=await next_request_number(db, actor.firm_id, date.today()), org_id=org_id,
        created_by_id=actor.id, service_id=service.id, service_version_id=version.id, team_id=service.team_id,
        priority=priority, financial_year=financial_year, period=period, description=description,
        status=RequestStatus.DRAFT,
        review_status=ReviewStatus.NOT_STARTED if version.requires_review else ReviewStatus.NOT_REQUIRED,
        commercial_status=CommercialStatus.NOT_REQUIRED,
        payment_status=PaymentStatus.NOT_REQUIRED if version.payment_stage == PaymentStage.NONE
        else PaymentStatus.NOT_REQUESTED,
    )
    db.add(req)
    await db.flush()

    # Copy the version's templates: later catalog edits never alter this request.
    for item in (await db.execute(select(ServiceChecklistItem).where(ServiceChecklistItem.version_id == version.id)
                                  .order_by(ServiceChecklistItem.sort))).scalars():
        db.add(RequestDocument(request_id=req.id, name=item.name, description=item.description,
                               mandatory=item.mandatory, cardinality=item.cardinality, sort=item.sort))
    for item in (await db.execute(select(ServiceStepItem).where(ServiceStepItem.version_id == version.id)
                                  .order_by(ServiceStepItem.sort))).scalars():
        db.add(RequestStep(request_id=req.id, name=item.name, sort=item.sort, sla_days=item.sla_days))
    await activity.record(db, actor, "request.created", f"Draft request created for {service.name}", request=req,
                          customer_visible=True)
    return req


async def update_draft(db, actor: Actor, req: ServiceRequest, **fields) -> None:
    ensure_customer_of(actor, req)
    if req.status != RequestStatus.DRAFT:
        raise DomainError("Only a draft can be edited.")
    for k, v in fields.items():
        if v is not None:
            setattr(req, k, v)
    _bump(req)


async def _store(file: BinaryIO, filename: str, content_type: str | None, prefix: str) -> tuple[str, str, int]:
    ct = check_content_type(content_type, filename)
    key, size = get_storage().save(file, prefix=prefix)
    return key, ct, size


async def upload_document(db, actor: Actor, req: ServiceRequest, doc: RequestDocument, file: BinaryIO,
                          filename: str, content_type: str | None) -> DocumentFile:
    if doc.request_id != req.id:
        raise NotFound("Document not found.")
    if actor.is_customer:
        ensure_customer_of(actor, req)
    else:
        ensure_team_worker(actor, req)
    if req.status not in {RequestStatus.DRAFT, *OPEN_STATES}:
        raise DomainError("Documents can no longer be changed on this request.")
    if doc.status == DocumentStatus.VERIFIED and actor.is_customer:
        raise DomainError("This document is already verified. Contact your expert if it needs replacing.")

    key, ct, size = await _store(file, filename, content_type, f"requests/{req.id}/documents")
    files = list((await db.execute(select(DocumentFile).where(DocumentFile.document_id == doc.id))).scalars())
    if doc.cardinality == "single":
        for f in files:
            f.is_current = False
    df = DocumentFile(document_id=doc.id, version=len(files) + 1, filename=filename[:255], content_type=ct,
                      size=size, storage_key=key, uploaded_by_id=actor.id, uploaded_at=utcnow(), is_current=True)
    db.add(df)
    was = doc.status
    doc.status = DocumentStatus.RECEIVED
    doc.review_note = None if was == DocumentStatus.REJECTED else doc.review_note
    await db.flush()
    await activity.record(db, actor, "document.uploaded", f"Uploaded {filename} for {doc.name} (v{df.version})",
                          request=req, entity="document", entity_id=doc.id, customer_visible=True)
    if req.status in OPEN_STATES and actor.is_customer and req.assignee_id:
        await activity.notify_staff(db, [req.assignee_id], req, f"{req.number}: new document uploaded",
                                    f"{doc.name}: {filename}")
    _bump(req)
    return df


async def submit(db, actor: Actor, req: ServiceRequest) -> None:
    ensure_customer_of(actor, req)
    if req.status != RequestStatus.DRAFT:
        raise DomainError("This request has already been submitted.")
    missing = [d.name for d in await documents_of(db, req.id) if d.mandatory and d.status == DocumentStatus.PENDING]
    if missing:
        raise DomainError("Please upload: " + ", ".join(missing), code="documents_missing")
    v = await _version(db, req)
    now = utcnow()
    req.status = RequestStatus.SUBMITTED
    req.submitted_at = now
    req.due_at = now + timedelta(days=v.turnaround_days)
    if v.requires_estimate:
        req.commercial_status = CommercialStatus.ESTIMATE_PENDING
    _bump(req)
    await activity.record(db, actor, "request.submitted", "Request submitted", request=req, customer_visible=True)
    await activity.notify_staff(db, await team_user_ids(db, req.team_id), req,
                                f"New request {req.number} in your team queue")
    if not v.requires_estimate:
        await billing.issue_stage_invoice(db, req, v, PaymentStage.ADVANCE)


async def cancel(db, actor: Actor, req: ServiceRequest, reason: str | None) -> None:
    ensure_customer_of(actor, req)
    if req.status not in {RequestStatus.DRAFT, RequestStatus.SUBMITTED}:
        raise DomainError("Work has started on this request; please raise a query to cancel it.")
    req.status = RequestStatus.CANCELLED
    _bump(req)
    await activity.record(db, actor, "request.cancelled", f"Request cancelled{': ' + reason if reason else ''}",
                          request=req, customer_visible=True)


async def reply_to_query(db, actor: Actor, req: ServiceRequest, q: Query, body: str,
                         files: list[tuple[BinaryIO, str, str | None]]) -> QueryMessage:
    if q.request_id != req.id:
        raise NotFound("Query not found.")
    if actor.is_customer:
        ensure_customer_of(actor, req)
    else:
        ensure_team_member(actor, req)
    if q.status == QueryStatus.CLOSED:
        raise DomainError("This query is closed.")
    if not body.strip() and not files:
        raise InvalidInput("Write a reply or attach a file.")
    msg = QueryMessage(query_id=q.id, author_id=actor.id, body=body.strip(), created_at=utcnow())
    db.add(msg)
    await db.flush()
    for fh, name, ct in files:
        await _attach(db, actor, req, "query_message", msg.id, fh, name, ct)
    if actor.is_customer:
        q.status = QueryStatus.RESPONDED
        await activity.record(db, actor, "query.responded", f"Customer replied to {q.number}", request=req,
                              entity="query", entity_id=q.id, customer_visible=True)
        await activity.notify_staff(db, [req.assignee_id], req, f"{req.number}: customer replied to {q.number}")
        await sync_sla_pause(db, req)
    else:
        q.status = QueryStatus.OPEN
        await activity.record(db, actor, "query.followed_up", f"Follow-up on {q.number}", request=req,
                              entity="query", entity_id=q.id, customer_visible=True)
        await activity.notify_customer(db, req, f"{req.number}: follow-up on your query {q.number}")
        await sync_sla_pause(db, req)
    _bump(req)
    return msg


async def _attach(db, actor: Actor, req: ServiceRequest, owner_type: str, owner_id: uuid.UUID, fh: BinaryIO,
                  filename: str, content_type: str | None) -> Attachment:
    key, ct, size = await _store(fh, filename, content_type, f"requests/{req.id}/{owner_type}")
    a = Attachment(owner_type=owner_type, owner_id=owner_id, request_id=req.id, filename=filename[:255],
                   content_type=ct, size=size, storage_key=key, uploaded_by_id=actor.id, uploaded_at=utcnow())
    db.add(a)
    await db.flush()
    return a


async def attach_payment_proof(db, actor: Actor, req: ServiceRequest, fh: BinaryIO, filename: str,
                               content_type: str | None) -> Attachment:
    ensure_customer_of(actor, req)
    return await _attach(db, actor, req, "payment", req.id, fh, filename, content_type)


# --------------------------------------------------------------------------- staff: allocation

async def allocate(db, actor: Actor, req: ServiceRequest, assignee_id: uuid.UUID | None = None,
                   seen_version: int | None = None) -> None:
    """Allocate to me (no assignee_id), or a team lead assigns/reassigns to someone."""
    check_row_version(req, seen_version)
    target = assignee_id or actor.id
    if assignee_id and assignee_id != actor.id:
        ensure_lead(actor, req.team_id)
    else:
        ensure_team_member(actor, req)
        if req.assignee_id and req.assignee_id != actor.id:
            raise DomainError("Already allocated to someone else.", code="already_allocated")
    if req.status not in OPEN_STATES:
        raise DomainError("Only open requests can be allocated.")
    is_member = (await db.execute(
        select(func.count()).select_from(TeamMember)
        .where(TeamMember.team_id == req.team_id, TeamMember.user_id == target)
    )).scalar_one()
    if not is_member:
        raise InvalidInput("The assignee must be a member of the request's team.")
    previous = req.assignee_id
    req.assignee_id = target
    if req.status == RequestStatus.SUBMITTED:
        req.status = RequestStatus.IN_PROGRESS
        steps = await steps_of(db, req.id)
        if steps:
            steps[0].status = StepStatus.IN_PROGRESS
            steps[0].started_at = utcnow()
            req.current_step_id = steps[0].id
    _bump(req)
    from app.models import User
    target_user = await db.get(User, target)
    verb = "reassigned" if previous else "allocated"
    await activity.record(db, actor, f"request.{verb}", f"Request {verb} to {target_user.full_name}", request=req,
                          data={"from": str(previous) if previous else None, "to": str(target)})
    if previous is None:
        await activity.record(db, actor, "request.started", "An expert has started working on your request",
                              request=req, customer_visible=True)
    await activity.notify_staff(db, [target], req, f"{req.number} assigned to you", exclude=actor.id)


# --------------------------------------------------------------------------- staff: documents

async def review_document(db, actor: Actor, req: ServiceRequest, doc: RequestDocument, *, verify: bool,
                          note: str | None) -> None:
    ensure_team_worker(actor, req)
    _ensure_open(req)
    if doc.request_id != req.id:
        raise NotFound("Document not found.")
    if doc.status != DocumentStatus.RECEIVED:
        raise DomainError("Only a received document can be verified or rejected.")
    if not verify and not (note and note.strip()):
        raise InvalidInput("Tell the customer what is wrong with the document.")
    doc.status = DocumentStatus.VERIFIED if verify else DocumentStatus.REJECTED
    doc.review_note = note
    doc.reviewed_by_id = actor.id
    doc.reviewed_at = utcnow()
    _bump(req)
    if verify:
        await activity.record(db, actor, "document.verified", f"{doc.name} verified", request=req,
                              entity="document", entity_id=doc.id, customer_visible=True)
    else:
        await activity.record(db, actor, "document.rejected", f"{doc.name} needs to be re-uploaded: {note}",
                              request=req, entity="document", entity_id=doc.id, customer_visible=True)
        await activity.notify_customer(db, req, f"{req.number}: please re-upload {doc.name}", note)


async def request_document(db, actor: Actor, req: ServiceRequest, name: str, description: str | None) -> RequestDocument:
    ensure_team_worker(actor, req)
    _ensure_open(req)
    sort = (await db.execute(select(func.coalesce(func.max(RequestDocument.sort), 0))
                             .where(RequestDocument.request_id == req.id))).scalar_one() + 1
    doc = RequestDocument(request_id=req.id, name=name, description=description, mandatory=True,
                          source="requested", sort=sort, requested_by_id=actor.id)
    db.add(doc)
    await db.flush()
    _bump(req)
    await activity.record(db, actor, "document.requested", f"Additional document requested: {name}", request=req,
                          entity="document", entity_id=doc.id, customer_visible=True)
    await activity.notify_customer(db, req, f"{req.number}: we need another document", name)
    return doc


# --------------------------------------------------------------------------- staff: queries & notes

async def raise_query(db, actor: Actor, req: ServiceRequest, *, subject: str, body: str,
                      due_date: date | None, files: list[tuple[BinaryIO, str, str | None]]) -> Query:
    ensure_team_worker(actor, req)
    _ensure_open(req)
    count = (await db.execute(select(func.count()).select_from(Query).where(Query.request_id == req.id))).scalar_one()
    q = Query(request_id=req.id, number=f"Q-{count + 1:03d}", subject=subject, status=QueryStatus.OPEN,
              raised_by_id=actor.id, due_date=due_date)
    db.add(q)
    await db.flush()
    msg = QueryMessage(query_id=q.id, author_id=actor.id, body=body, created_at=utcnow())
    db.add(msg)
    await db.flush()
    for fh, name, ct in files:
        await _attach(db, actor, req, "query_message", msg.id, fh, name, ct)
    _bump(req)
    await activity.record(db, actor, "query.raised", f"Query {q.number} raised: {subject}", request=req,
                          entity="query", entity_id=q.id, customer_visible=True)
    await activity.notify_customer(db, req, f"{req.number}: we have a question", subject)
    await sync_sla_pause(db, req)
    return q


async def close_query(db, actor: Actor, req: ServiceRequest, q: Query) -> None:
    ensure_team_worker(actor, req)
    if q.request_id != req.id:
        raise NotFound("Query not found.")
    if q.status == QueryStatus.CLOSED:
        return
    q.status = QueryStatus.CLOSED
    q.closed_at = utcnow()
    _bump(req)
    await activity.record(db, actor, "query.closed", f"Query {q.number} closed", request=req, entity="query",
                          entity_id=q.id, customer_visible=True)
    await sync_sla_pause(db, req)


async def add_note(db, actor: Actor, req: ServiceRequest, body: str) -> InternalNote:
    ensure_team_member(actor, req)
    if not body.strip():
        raise InvalidInput("Note is empty.")
    n = InternalNote(request_id=req.id, author_id=actor.id, body=body.strip(), created_at=utcnow())
    db.add(n)
    await db.flush()
    await activity.record(db, actor, "note.added", "Internal note added", request=req, entity="note", entity_id=n.id)
    return n


# --------------------------------------------------------------------------- staff: workflow

async def complete_step(db, actor: Actor, req: ServiceRequest, step: RequestStep, comment: str | None,
                        seen_version: int | None = None) -> None:
    check_row_version(req, seen_version)
    ensure_team_worker(actor, req)
    _ensure_open(req)
    if step.request_id != req.id or step.id != req.current_step_id or step.status != StepStatus.IN_PROGRESS:
        raise DomainError("Only the current step can be completed.")
    steps = await steps_of(db, req.id)
    idx = next(i for i, s in enumerate(steps) if s.id == step.id)
    if idx > 0 or len(steps) == 1:
        gate = await work_gate(db, req)
        if gate:
            raise DomainError(gate, code="gate_closed")
    if req.review_status == ReviewStatus.PENDING:
        raise DomainError("The request is with the reviewer.")
    now = utcnow()
    step.status = StepStatus.DONE
    step.completed_at = now
    step.completed_by_id = actor.id
    step.comment = comment
    nxt = steps[idx + 1] if idx + 1 < len(steps) else None
    if nxt:
        nxt.status = StepStatus.IN_PROGRESS
        nxt.started_at = now
        req.current_step_id = nxt.id
    else:
        req.current_step_id = None
    _bump(req)
    await activity.record(db, actor, "step.completed", f"Step completed: {step.name}", request=req, entity="step",
                          entity_id=step.id, data={"comment": comment} if comment else None, customer_visible=True)
    if nxt is None:
        await _on_work_complete(db, actor, req)


async def _on_work_complete(db, actor: Actor, req: ServiceRequest) -> None:
    v = await _version(db, req)
    if v.requires_review:
        return  # invoice (if before_delivery) waits for review approval
    await billing.issue_stage_invoice(db, req, v, PaymentStage.BEFORE_DELIVERY)


async def reopen_step(db, actor: Actor, req: ServiceRequest, step: RequestStep) -> None:
    """Move work back to an earlier step (e.g. after the reviewer returns it)."""
    ensure_team_worker(actor, req)
    _ensure_open(req)
    if req.review_status == ReviewStatus.PENDING:
        raise DomainError("The request is with the reviewer.")
    steps = await steps_of(db, req.id)
    if step.request_id != req.id or step.status != StepStatus.DONE:
        raise DomainError("Only a completed step can be reopened.")
    for s in steps:
        if s.sort >= step.sort:
            s.status = StepStatus.TODO
            s.completed_at = None
            s.completed_by_id = None
    step.status = StepStatus.IN_PROGRESS
    step.started_at = utcnow()
    req.current_step_id = step.id
    if req.review_status == ReviewStatus.APPROVED:
        req.review_status = ReviewStatus.NOT_STARTED
    _bump(req)
    await activity.record(db, actor, "step.reopened", f"Step reopened: {step.name}", request=req, entity="step",
                          entity_id=step.id)


async def submit_for_review(db, actor: Actor, req: ServiceRequest, comment: str | None) -> None:
    ensure_team_worker(actor, req)
    _ensure_open(req)
    v = await _version(db, req)
    if not v.requires_review:
        raise DomainError("This service does not need internal review.")
    if any(s.status != StepStatus.DONE for s in await steps_of(db, req.id)):
        raise DomainError("Complete all workflow steps before submitting for review.")
    if req.review_status in {ReviewStatus.PENDING, ReviewStatus.APPROVED}:
        raise DomainError("Already submitted for review.")
    req.review_status = ReviewStatus.PENDING
    req.prepared_by_id = req.assignee_id or actor.id
    db.add(ReviewEvent(request_id=req.id, actor_id=actor.id, action="submitted", comment=comment, created_at=utcnow()))
    _bump(req)
    await activity.record(db, actor, "review.submitted", "Submitted for internal review", request=req, data={"comment": comment})
    await activity.notify_staff(db, await team_user_ids(db, req.team_id, StaffRole.REVIEWER), req,
                                f"{req.number} is ready for your review", comment, exclude=actor.id)


async def review_decision(db, actor: Actor, req: ServiceRequest, *, approve: bool, comment: str | None) -> None:
    ensure_reviewer(actor, req)
    _ensure_open(req)
    if req.review_status != ReviewStatus.PENDING:
        raise DomainError("This request is not awaiting review.")
    if actor.id in {req.prepared_by_id, req.assignee_id}:
        raise Forbidden("You prepared this work, so someone else must review it.", code="segregation_of_duties")
    if not approve and not (comment and comment.strip()):
        raise InvalidInput("Explain what needs correcting.")
    req.review_status = ReviewStatus.APPROVED if approve else ReviewStatus.RETURNED
    req.reviewer_id = actor.id
    db.add(ReviewEvent(request_id=req.id, actor_id=actor.id, action="approved" if approve else "returned",
                       comment=comment, created_at=utcnow()))
    _bump(req)
    await activity.record(db, actor, "review.approved" if approve else "review.returned",
                          "Review approved" if approve else f"Returned for correction: {comment}", request=req)
    await activity.notify_staff(db, [req.assignee_id], req,
                                f"{req.number}: review {'approved' if approve else 'returned for correction'}", comment)
    if approve:
        await billing.issue_stage_invoice(db, req, await _version(db, req), PaymentStage.BEFORE_DELIVERY)


# --------------------------------------------------------------------------- staff: delivery

async def add_deliverable(db, actor: Actor, req: ServiceRequest, title: str, fh: BinaryIO, filename: str,
                          content_type: str | None) -> Deliverable:
    ensure_team_worker(actor, req)
    _ensure_open(req)
    a = await _attach(db, actor, req, "deliverable", req.id, fh, filename, content_type)
    d = Deliverable(request_id=req.id, title=title or filename, attachment_id=a.id, created_by_id=actor.id,
                    created_at=utcnow())
    db.add(d)
    await db.flush()
    a.owner_id = d.id
    await activity.record(db, actor, "deliverable.added", f"Deliverable uploaded: {d.title}", request=req,
                          entity="deliverable", entity_id=d.id)
    return d


async def delivery_blockers(db, req: ServiceRequest) -> list[str]:
    v = await _version(db, req)
    out = []
    if any(s.status != StepStatus.DONE for s in await steps_of(db, req.id)):
        out.append("All workflow steps must be completed.")
    if v.requires_review and req.review_status != ReviewStatus.APPROVED:
        out.append("Internal review must be approved.")
    has_deliverable = (await db.execute(
        select(func.count()).select_from(Deliverable).where(Deliverable.request_id == req.id)
    )).scalar_one()
    if not has_deliverable:
        out.append("Upload at least one deliverable.")
    open_q = (await db.execute(select(func.count()).select_from(Query).where(
        Query.request_id == req.id, Query.status != QueryStatus.CLOSED))).scalar_one()
    if open_q:
        out.append("Close all open queries.")
    if (v.delivery_requires_payment and v.payment_stage != PaymentStage.AFTER_DELIVERY
            and req.payment_status not in billing.SETTLED):
        out.append("Payment must be received before delivery.")
    return out


async def deliver(db, actor: Actor, req: ServiceRequest, comment: str | None, seen_version: int | None = None) -> None:
    check_row_version(req, seen_version)
    ensure_team_worker(actor, req)
    _ensure_open(req)
    blockers = await delivery_blockers(db, req)
    if blockers:
        raise DomainError(" ".join(blockers), code="delivery_blocked")
    req.status = RequestStatus.DELIVERED
    req.delivered_at = utcnow()
    _bump(req)
    await activity.record(db, actor, "request.delivered", "Service delivered" + (f": {comment}" if comment else ""),
                          request=req, customer_visible=True)
    await activity.notify_customer(db, req, f"{req.number} has been delivered", "Your documents are ready to download.")
    await billing.issue_stage_invoice(db, req, await _version(db, req), PaymentStage.AFTER_DELIVERY)
    await billing.refresh_payment_status(db, req)
    await billing.maybe_close(db, req)
