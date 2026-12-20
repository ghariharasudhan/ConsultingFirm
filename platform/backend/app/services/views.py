"""Read models. Customer views and staff views are built by separate functions
so internal data (notes, review, assignment, internal statuses) can only ever
reach staff responses."""

import uuid
from collections import defaultdict
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.models import (
    Attachment, AuditEvent, Deliverable, DocumentFile, Estimate, InternalNote, Invoice, Organisation, Payment,
    Query, QueryMessage, RequestDocument, RequestStep, ReviewEvent, Service, ServiceCategory, ServiceRequest,
    ServiceVersion, Team, User,
)
from app.models.enums import DocumentStatus, InvoiceStatus, PaymentStage, QueryStatus, RequestStatus
from app.services import workflow
from app.services.status import RequestFacts, customer_status


def iso(d) -> str | None:
    return d.isoformat() if d else None


async def user_names(db: AsyncSession, ids) -> dict[uuid.UUID, str]:
    ids = {i for i in ids if i}
    if not ids:
        return {}
    return dict((await db.execute(select(User.id, User.full_name).where(User.id.in_(ids)))).all())


def sla_info(req: ServiceRequest) -> dict:
    if not req.due_at or req.status not in workflow.OPEN_STATES:
        return {"due_at": iso(req.due_at), "state": "none", "hours_left": None, "paused": False}
    now = req.sla_paused_at or utcnow()
    hours = (req.due_at - now).total_seconds() / 3600
    state = "breached" if hours < 0 else "at_risk" if hours < 24 else "on_track"
    return {"due_at": iso(req.due_at), "state": state, "hours_left": round(hours, 1),
            "paused": req.sla_paused_at is not None}


async def facts_for(db: AsyncSession, request_ids: list[uuid.UUID]) -> dict[uuid.UUID, RequestFacts]:
    facts = {rid: RequestFacts() for rid in request_ids}
    if not request_ids:
        return facts
    for rid, n in (await db.execute(
        select(Query.request_id, func.count()).where(Query.request_id.in_(request_ids), Query.status == QueryStatus.OPEN)
        .group_by(Query.request_id)
    )).all():
        facts[rid].open_queries = n
    for rid, n in (await db.execute(
        select(RequestDocument.request_id, func.count()).where(
            RequestDocument.request_id.in_(request_ids), RequestDocument.mandatory.is_(True),
            RequestDocument.status.in_([DocumentStatus.PENDING, DocumentStatus.REJECTED]))
        .group_by(RequestDocument.request_id)
    )).all():
        facts[rid].docs_needing_upload = n
    open_invs = (await db.execute(
        select(Invoice).where(
            Invoice.request_id.in_(request_ids), Invoice.status.in_([InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID]))
    )).scalars().all()
    pending = dict((await db.execute(
        select(Payment.invoice_id, func.sum(Payment.amount)).where(
            Payment.invoice_id.in_([i.id for i in open_invs]), Payment.status == "submitted").group_by(Payment.invoice_id)
    )).all()) if open_invs else {}
    owed_by_req: dict = defaultdict(lambda: [0, 0])  # [outstanding, covered by submitted proofs]
    for inv in open_invs:
        facts[inv.request_id].has_unpaid_invoice = True
        if inv.trigger in {PaymentStage.ADVANCE, PaymentStage.BEFORE_DELIVERY}:
            facts[inv.request_id].has_unpaid_blocking_invoice = True
        owed_by_req[inv.request_id][0] += inv.total - inv.amount_paid
        owed_by_req[inv.request_id][1] += min(pending.get(inv.id, 0), inv.total - inv.amount_paid)
    for rid, (owed, covered) in owed_by_req.items():
        facts[rid].payment_under_review = owed > 0 and covered >= owed
    return facts


async def _lookups(db, reqs: list[ServiceRequest]):
    services = {s.id: s for s in (await db.execute(
        select(Service).where(Service.id.in_({r.service_id for r in reqs})))).scalars()} if reqs else {}
    cats = {c.id: c for c in (await db.execute(
        select(ServiceCategory).where(ServiceCategory.id.in_({s.category_id for s in services.values()})))).scalars()} if services else {}
    orgs = dict((await db.execute(select(Organisation.id, Organisation.name)
                                  .where(Organisation.id.in_({r.org_id for r in reqs})))).all()) if reqs else {}
    teams = dict((await db.execute(select(Team.id, Team.name)
                                   .where(Team.id.in_({r.team_id for r in reqs})))).all()) if reqs else {}
    steps = dict((await db.execute(select(RequestStep.id, RequestStep.name)
                                   .where(RequestStep.id.in_({r.current_step_id for r in reqs if r.current_step_id})))).all())
    return services, cats, orgs, teams, steps


# --------------------------------------------------------------------------- customer

async def customer_request_rows(db, reqs: list[ServiceRequest]) -> list[dict]:
    services, cats, _, _, _ = await _lookups(db, reqs)
    facts = await facts_for(db, [r.id for r in reqs])
    out = []
    for r in reqs:
        s = services[r.service_id]
        cs = customer_status(r, facts[r.id])
        out.append({
            "id": str(r.id), "number": r.number, "service": s.name, "service_slug": s.slug,
            "category": cats[s.category_id].name, "icon": s.icon, "financial_year": r.financial_year,
            "submitted_at": iso(r.submitted_at), "created_at": iso(r.created_at), "updated_at": iso(r.updated_at),
            "delivered_at": iso(r.delivered_at), "status": cs.label, "tone": cs.tone,
            "action_needed": cs.action_needed, "next_action": cs.action, "is_open": r.status in workflow.OPEN_STATES,
            "raw_status": r.status,
        })
    return out


def _file(f: DocumentFile, names) -> dict:
    return {"id": str(f.id), "version": f.version, "filename": f.filename, "size": f.size,
            "content_type": f.content_type, "uploaded_at": iso(f.uploaded_at),
            "uploaded_by": names.get(f.uploaded_by_id), "is_current": f.is_current,
            "url": f"/api/v1/files/document/{f.id}"}


def _attachment(a: Attachment) -> dict:
    return {"id": str(a.id), "filename": a.filename, "size": a.size, "content_type": a.content_type,
            "url": f"/api/v1/files/attachment/{a.id}"}


async def _documents(db, req_id) -> list[dict]:
    docs = await workflow.documents_of(db, req_id)
    files = list((await db.execute(select(DocumentFile).where(DocumentFile.document_id.in_([d.id for d in docs]))
                                   .order_by(DocumentFile.version.desc()))).scalars()) if docs else []
    names = await user_names(db, [f.uploaded_by_id for f in files] + [d.reviewed_by_id for d in docs])
    by_doc = defaultdict(list)
    for f in files:
        by_doc[f.document_id].append(_file(f, names))
    return [{"id": str(d.id), "name": d.name, "description": d.description, "mandatory": d.mandatory,
             "cardinality": d.cardinality, "source": d.source, "status": d.status, "review_note": d.review_note,
             "reviewed_by": names.get(d.reviewed_by_id), "reviewed_at": iso(d.reviewed_at), "files": by_doc[d.id]}
            for d in docs]


async def _queries(db, req_id) -> list[dict]:
    qs = list((await db.execute(select(Query).where(Query.request_id == req_id).order_by(Query.created_at))).scalars())
    if not qs:
        return []
    msgs = list((await db.execute(select(QueryMessage).where(QueryMessage.query_id.in_([q.id for q in qs]))
                                  .order_by(QueryMessage.created_at))).scalars())
    atts = list((await db.execute(select(Attachment).where(
        Attachment.owner_type == "query_message", Attachment.owner_id.in_([m.id for m in msgs])))).scalars()) if msgs else []
    users = {u.id: u for u in (await db.execute(select(User).where(
        User.id.in_({m.author_id for m in msgs} | {q.raised_by_id for q in qs})))).scalars()}
    att_by = defaultdict(list)
    for a in atts:
        att_by[a.owner_id].append(_attachment(a))
    msg_by = defaultdict(list)
    for m in msgs:
        u = users.get(m.author_id)
        msg_by[m.query_id].append({"id": str(m.id), "body": m.body, "created_at": iso(m.created_at),
                                   "author": u.full_name if u else "", "from_customer": u.kind == "customer" if u else False,
                                   "attachments": att_by[m.id]})
    return [{"id": str(q.id), "number": q.number, "subject": q.subject, "status": q.status,
             "due_date": iso(q.due_date), "created_at": iso(q.created_at), "closed_at": iso(q.closed_at),
             "raised_by": users[q.raised_by_id].full_name, "messages": msg_by[q.id]} for q in qs]


def _estimate(e: Estimate) -> dict:
    return {"id": str(e.id), "revision": e.revision, "amount": str(e.amount), "discount": str(e.discount),
            "tax_rate": str(e.tax_rate), "tax_amount": str(e.tax_amount), "total": str(e.total),
            "scope_notes": e.scope_notes, "status": e.status, "sent_at": iso(e.sent_at), "decided_at": iso(e.decided_at),
            "rejection_reason": e.rejection_reason, "created_at": iso(e.created_at)}


def invoice_dict(i: Invoice, payments: list[Payment] | None = None, atts: dict | None = None) -> dict:
    today = utcnow().date()
    outstanding = i.total - i.amount_paid if i.status in {InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID} else 0
    return {"id": str(i.id), "number": i.number, "request_id": str(i.request_id), "description": i.description,
            "invoice_date": iso(i.invoice_date), "due_date": iso(i.due_date), "base_amount": str(i.base_amount),
            "tax_rate": str(i.tax_rate), "cgst": str(i.cgst), "sgst": str(i.sgst), "igst": str(i.igst),
            "total": str(i.total), "amount_paid": str(i.amount_paid), "outstanding": str(outstanding),
            "status": i.status, "trigger": i.trigger, "overdue": bool(outstanding) and i.due_date < today,
            "payments": [{"id": str(p.id), "amount": str(p.amount), "paid_on": iso(p.paid_on), "mode": p.mode,
                          "reference": p.reference, "status": p.status, "note": p.note,
                          "proof": (atts or {}).get(p.proof_attachment_id)} for p in (payments or [])]}


async def invoices_for_requests(db, request_ids: list[uuid.UUID]) -> list[dict]:
    invs = list((await db.execute(select(Invoice).where(Invoice.request_id.in_(request_ids))
                                  .order_by(Invoice.invoice_date.desc(), Invoice.number.desc()))).scalars())
    pays = list((await db.execute(select(Payment).where(Payment.invoice_id.in_([i.id for i in invs]))
                                  .order_by(Payment.created_at))).scalars()) if invs else []
    atts = {a.id: _attachment(a) for a in (await db.execute(select(Attachment).where(
        Attachment.id.in_([p.proof_attachment_id for p in pays if p.proof_attachment_id])))).scalars()} if pays else {}
    by = defaultdict(list)
    for p in pays:
        by[p.invoice_id].append(p)
    return [invoice_dict(i, by[i.id], atts) for i in invs]


async def _deliverables(db, req_id) -> list[dict]:
    rows = (await db.execute(select(Deliverable, Attachment).join(Attachment, Attachment.id == Deliverable.attachment_id)
                             .where(Deliverable.request_id == req_id).order_by(Deliverable.created_at))).all()
    return [{"id": str(d.id), "title": d.title, "created_at": iso(d.created_at), "file": _attachment(a)} for d, a in rows]


async def _timeline(db, req_id, customer: bool) -> list[dict]:
    stmt = select(AuditEvent).where(AuditEvent.request_id == req_id).order_by(AuditEvent.created_at.desc())
    if customer:
        stmt = stmt.where(AuditEvent.customer_visible.is_(True))
    events = list((await db.execute(stmt)).scalars())
    out = []
    for e in events:
        item = {"id": str(e.id), "action": e.action, "summary": e.summary, "at": iso(e.created_at)}
        # Customers see "Our team" rather than individual staff names in the timeline.
        item["actor"] = e.actor_label if not customer else (
            "You" if e.action.startswith(("request.created", "request.submitted", "document.uploaded",
                                          "query.responded", "estimate.approved", "estimate.rejected",
                                          "payment.submitted", "request.cancelled")) else "Our team")
        out.append(item)
    return out


async def progress(db, req: ServiceRequest) -> list[dict]:
    """Simple customer-facing milestones, independent of the internal step list."""
    s = req.status
    started = s in {RequestStatus.IN_PROGRESS, RequestStatus.DELIVERED, RequestStatus.CLOSED}
    delivered = s in {RequestStatus.DELIVERED, RequestStatus.CLOSED}
    return [
        {"label": "Submitted", "done": req.submitted_at is not None, "at": iso(req.submitted_at)},
        {"label": "Expert assigned", "done": started},
        {"label": "Work in progress", "done": delivered, "current": started and not delivered},
        {"label": "Delivered", "done": delivered, "at": iso(req.delivered_at)},
        {"label": "Completed", "done": s == RequestStatus.CLOSED, "at": iso(req.closed_at)},
    ]


async def customer_request_detail(db, req: ServiceRequest) -> dict:
    row = (await customer_request_rows(db, [req]))[0]
    version = await db.get(ServiceVersion, req.service_version_id)
    estimates = list((await db.execute(select(Estimate).where(
        Estimate.request_id == req.id, Estimate.status.in_(["sent", "approved", "rejected"]))
        .order_by(Estimate.revision.desc()))).scalars())
    org = await db.get(Organisation, req.org_id)
    return {
        **row, "row_version": req.row_version, "description": req.description, "period": req.period,
        "priority": req.priority, "organisation": org.name,
        "service_info": {"timeline": version.timeline_text, "turnaround_days": version.turnaround_days,
                         "fee_text": version.fee_text, "requires_estimate": version.requires_estimate},
        "progress": await progress(db, req),
        "documents": await _documents(db, req.id),
        "queries": await _queries(db, req.id),
        "estimates": [_estimate(e) for e in estimates],
        "invoices": await invoices_for_requests(db, [req.id]),
        "deliverables": await _deliverables(db, req.id) if req.status in {RequestStatus.DELIVERED, RequestStatus.CLOSED} else [],
        "timeline": await _timeline(db, req.id, customer=True),
    }


# --------------------------------------------------------------------------- staff

async def staff_request_rows(db, reqs: list[ServiceRequest]) -> list[dict]:
    services, cats, orgs, teams, steps = await _lookups(db, reqs)
    facts = await facts_for(db, [r.id for r in reqs])
    names = await user_names(db, [r.assignee_id for r in reqs])
    out = []
    for r in reqs:
        s = services[r.service_id]
        f = facts[r.id]
        out.append({
            "id": str(r.id), "number": r.number, "customer": orgs.get(r.org_id), "org_id": str(r.org_id),
            "service": s.name, "service_code": s.code, "category": cats[s.category_id].name,
            "team": teams.get(r.team_id), "team_id": str(r.team_id), "priority": r.priority,
            "financial_year": r.financial_year, "status": r.status, "review_status": r.review_status,
            "commercial_status": r.commercial_status, "payment_status": r.payment_status,
            "assignee": names.get(r.assignee_id), "assignee_id": str(r.assignee_id) if r.assignee_id else None,
            "current_step": steps.get(r.current_step_id), "submitted_at": iso(r.submitted_at),
            "updated_at": iso(r.updated_at), "sla": sla_info(r), "open_queries": f.open_queries,
            "docs_pending": f.docs_needing_upload, "row_version": r.row_version,
        })
    return out


async def staff_request_detail(db, req: ServiceRequest, viewer_id: uuid.UUID) -> dict:
    row = (await staff_request_rows(db, [req]))[0]
    version = await db.get(ServiceVersion, req.service_version_id)
    org = await db.get(Organisation, req.org_id)
    steps = await workflow.steps_of(db, req.id)
    notes = list((await db.execute(select(InternalNote).where(InternalNote.request_id == req.id)
                                   .order_by(InternalNote.created_at.desc()))).scalars())
    reviews = list((await db.execute(select(ReviewEvent).where(ReviewEvent.request_id == req.id)
                                     .order_by(ReviewEvent.created_at.desc()))).scalars())
    estimates = list((await db.execute(select(Estimate).where(Estimate.request_id == req.id)
                                       .order_by(Estimate.revision.desc()))).scalars())
    creator = await db.get(User, req.created_by_id)
    names = await user_names(db, [s.completed_by_id for s in steps] + [n.author_id for n in notes]
                             + [e.actor_id for e in reviews] + [req.prepared_by_id, req.reviewer_id])
    gate = await workflow.work_gate(db, req)
    blockers = await workflow.delivery_blockers(db, req) if req.status in workflow.OPEN_STATES else []
    return {
        **row, "description": req.description, "period": req.period,
        "customer_info": {"name": org.name, "kind": org.kind, "pan": org.pan, "gstin": org.gstin,
                          "email": org.email, "phone": org.phone, "address": org.address,
                          "contact": creator.full_name, "contact_email": creator.email},
        "config": {"requires_estimate": version.requires_estimate, "requires_review": version.requires_review,
                   "payment_stage": version.payment_stage, "delivery_requires_payment": version.delivery_requires_payment,
                   "turnaround_days": version.turnaround_days, "base_fee": str(version.base_fee) if version.base_fee else None,
                   "tax_rate": str(version.tax_rate), "version": version.version},
        "steps": [{"id": str(s.id), "name": s.name, "status": s.status, "sla_days": s.sla_days,
                   "started_at": iso(s.started_at), "completed_at": iso(s.completed_at),
                   "completed_by": names.get(s.completed_by_id), "comment": s.comment} for s in steps],
        "work_gate": gate,
        "delivery_blockers": blockers,
        "prepared_by": names.get(req.prepared_by_id), "reviewer": names.get(req.reviewer_id),
        "can_review": req.review_status == "pending" and viewer_id not in {req.prepared_by_id, req.assignee_id},
        "reviews": [{"id": str(e.id), "action": e.action, "comment": e.comment, "by": names.get(e.actor_id),
                     "at": iso(e.created_at)} for e in reviews],
        "documents": await _documents(db, req.id),
        "queries": await _queries(db, req.id),
        "notes": [{"id": str(n.id), "body": n.body, "author": names.get(n.author_id), "at": iso(n.created_at)} for n in notes],
        "estimates": [_estimate(e) for e in estimates],
        "invoices": await invoices_for_requests(db, [req.id]),
        "deliverables": await _deliverables(db, req.id),
        "timeline": await _timeline(db, req.id, customer=False),
    }


def ago_days(d: datetime | None) -> int | None:
    return None if d is None else (utcnow() - d).days
