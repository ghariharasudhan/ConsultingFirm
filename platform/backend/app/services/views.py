"""Read models. Customer views and staff views are built by separate functions, so internal
data (internal tickets, review, assignment, internal status names) only ever reaches staff."""

import uuid
from collections import defaultdict

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import (
    AuditEvent, Customer, CustomerUser, DocumentType, Payment, RequestDocument, RequestDocumentFile, ServiceRequest, StoredFile, Team,
    TeamMember, Ticket, TicketMessage, User, WorkItem, WorkItemFile,
)
from app.services import doctypes
from app.services import permissions as P
from app.services import statuses as S
from app.services import workflow as W
from app.services.actor import Actor
from app.services.customers import SOURCES


def file_out(f: StoredFile) -> dict:
    return {"id": f.id, "filename": f.filename, "size": f.size, "content_type": f.content_type,
            "uploaded_at": f.uploaded_at}


async def _names(db: AsyncSession, ids) -> dict[uuid.UUID, str]:
    ids = {i for i in ids if i}
    if not ids:
        return {}
    return dict((await db.execute(select(User.id, User.full_name).where(User.id.in_(ids)))).all())


def origin(req: ServiceRequest) -> dict:
    """Who created the request. Only staff give a source, so an empty one means the customer sent it."""
    return {"by": "staff" if req.source else "customer", "source": SOURCES.get(req.source, req.source) if req.source else None}


def payment_out(p: Payment) -> dict:
    return {"id": p.id, "stage": p.stage, "amount": str(p.amount), "note": p.note, "state": p.state,
            "requested_at": p.requested_at, "mode": p.mode, "mode_label": W.PAY_MODES.get(p.mode or ""),
            "reference": p.reference, "paid_on": p.paid_on, "proof_file_id": p.proof_file_id,
            "reported_at": p.reported_at, "confirmed_at": p.confirmed_at, "returned_note": p.returned_note}


def path_of(req: ServiceRequest) -> list[str]:
    """The main statuses this request goes through, in order (for the stepper)."""
    path = [S.SUBMITTED]
    if req.uses_estimate:
        path.append(S.ESTIMATE)
    if req.uses_advance:
        path.append(S.ADVANCE)
    path.append(S.IN_PROGRESS)
    if req.uses_review:
        path.append(S.REVIEW)
    if req.uses_pre_delivery:
        path.append(S.PRE_DELIVERY)
    if req.uses_final:
        path.append(S.FINAL_PAYMENT)
    path.append(S.COMPLETED)
    return path


async def _documents(db: AsyncSession, req: ServiceRequest, names: dict) -> list[dict]:
    docs = (await db.execute(select(RequestDocument).where(RequestDocument.request_id == req.id)
                             .order_by(RequestDocument.sort, RequestDocument.name))).scalars().all()
    files = defaultdict(list)
    if docs:
        for link, f, type_name in (await db.execute(
            select(RequestDocumentFile, StoredFile, DocumentType.name)
            .join(StoredFile, StoredFile.id == RequestDocumentFile.file_id)
            .outerjoin(DocumentType, DocumentType.id == RequestDocumentFile.document_type_id)
            .where(RequestDocumentFile.document_id.in_([d.id for d in docs])).order_by(StoredFile.uploaded_at)
        )).all():
            files[link.document_id].append({**file_out(f), "document_type": type_name})
    types = await doctypes.for_request_documents(db, [d.id for d in docs])
    return [{"id": d.id, "name": d.name, "explanation": d.explanation, "required": d.required,
             "types": [doctypes.type_out(t) for t in types[d.id]] or [{"code": doctypes.OTHER_CODE, "name": "Other document"}],
             "review_state": d.review_state,
             "reviewed_by": names.get(d.reviewed_by_id), "reviewed_at": d.reviewed_at, "files": files[d.id]}
            for d in docs]


async def _tickets(db: AsyncSession, req: ServiceRequest, *, customer: bool) -> list[dict]:
    q = select(Ticket).where(Ticket.request_id == req.id)
    if customer:
        q = q.where(Ticket.kind == "external")
    tickets = (await db.execute(q.order_by(Ticket.created_at))).scalars().all()
    if not tickets:
        return []
    msgs = (await db.execute(select(TicketMessage).where(TicketMessage.ticket_id.in_([t.id for t in tickets]))
                             .order_by(TicketMessage.created_at))).scalars().all()
    authors = {u.id: u for u in (await db.execute(select(User).where(User.id.in_({m.author_id for m in msgs})))).scalars()}
    file_ids = {m.file_id for m in msgs if m.file_id}
    files = {f.id: f for f in (await db.execute(select(StoredFile).where(StoredFile.id.in_(file_ids)))).scalars()} if file_ids else {}
    by_ticket = defaultdict(list)
    for m in msgs:
        a = authors[m.author_id]
        if customer:
            who = "You" if a.kind == "customer" else f"{settings.firm_name} team"
        else:
            who = a.full_name
        by_ticket[m.ticket_id].append({"id": m.id, "author": who, "side": a.kind if a.kind == "customer" else "staff",
                                       "body": m.body, "file": file_out(files[m.file_id]) if m.file_id in files else None,
                                       "created_at": m.created_at, **({} if customer else {"author_id": m.author_id})})
    names = {}
    if not customer:
        items = {i.id: i.name for i in (await db.execute(select(WorkItem).where(WorkItem.request_id == req.id))).scalars()}
        docs = {d.id: d.name for d in (await db.execute(select(RequestDocument).where(RequestDocument.request_id == req.id))).scalars()}
        names = {**{k: f"Work item · {v}" for k, v in items.items()}, **{k: f"Document · {v}" for k, v in docs.items()}}
    out = []
    for t in tickets:
        row = {"id": t.id, "number": t.number, "subject": t.subject, "state": t.state, "created_at": t.created_at,
               "updated_at": t.updated_at, "messages": by_ticket[t.id]}
        if customer:
            row["needs_reply"] = t.state == "pending_customer"
        else:
            row.update(kind=t.kind, waiting_for_customer=t.waiting_for_customer, document_id=t.document_id,
                       work_item_id=t.work_item_id, link=names.get(t.work_item_id) or names.get(t.document_id))
        out.append(row)
    return out


async def staff_detail(db: AsyncSession, actor: Actor, req: ServiceRequest) -> dict:
    statuses = await S.all_statuses(db)
    status = statuses[req.status_code]
    payment = await W.current_payment(db, req)
    customer = await db.get(Customer, req.customer_id)
    team = await db.get(Team, req.team_id)
    items = (await db.execute(select(WorkItem).where(WorkItem.request_id == req.id).order_by(WorkItem.sort))).scalars().all()
    item_files = defaultdict(list)
    if items:
        for link, f in (await db.execute(
            select(WorkItemFile, StoredFile).join(StoredFile, StoredFile.id == WorkItemFile.file_id)
            .where(WorkItemFile.work_item_id.in_([i.id for i in items])).order_by(StoredFile.uploaded_at)
        )).all():
            item_files[link.work_item_id].append((link, f))
    events = (await db.execute(select(AuditEvent).where(AuditEvent.request_id == req.id,
                                                        AuditEvent.action != "customer_status")
                               .order_by(AuditEvent.created_at.desc()))).scalars().all()
    payments = (await db.execute(select(Payment).where(Payment.request_id == req.id)
                                 .order_by(Payment.requested_at))).scalars().all()
    names = await _names(db, [req.assignee_id, req.created_by_id] + [i.completed_by_id for i in items]
                         + [f.uploaded_by_id for lst in item_files.values() for _, f in lst])
    names.update(await _names(db, [d for d in (await db.execute(select(RequestDocument.reviewed_by_id).where(
        RequestDocument.request_id == req.id))).scalars()]))

    is_agent = req.assignee_id == actor.id and actor.can(P.WORK) and req.team_id in actor.team_ids
    is_lead = req.team_id in actor.lead_team_ids or actor.can(P.VIEW_ALL)
    members = []
    if is_lead:
        members = [{"id": i, "name": n} for i, n in (await db.execute(
            select(User.id, User.full_name).join(TeamMember, TeamMember.user_id == User.id)
            .where(TeamMember.team_id == req.team_id, User.is_active.is_(True)).order_by(User.full_name))).all()]
    reviewers = []
    if req.uses_review:
        rows = (await db.execute(select(User.id, User.full_name, Role.permissions).join(UserRole, UserRole.user_id == User.id)
                                 .join(Role, Role.id == UserRole.role_id)
                                 .where(User.is_active.is_(True), User.kind != "customer").order_by(User.full_name))).all()
        reviewers = list({i: n for i, n, perms in rows if P.REVIEW in perms and i != req.assignee_id}.values())
    agent_moves = []
    if is_agent and (status.code == S.IN_PROGRESS or status.kind == "agent"):
        agent_moves = [{"code": s.code, "name": s.name, "pending_with": s.pending_with or "agent", "pauses_sla": s.pauses_sla}
                       for s in statuses.values()
                       if s.is_active and s.code != status.code and (s.kind == "agent" or s.code == S.IN_PROGRESS)]
    return {
        "id": req.id, "number": req.number, "service_name": req.service_name, "service_id": req.service_id,
        "status": {"code": status.code, "name": status.name, "kind": status.kind, "customer_label": status.customer_label},
        "pending_with": W.pending_with(req, status, payment, req.id in await W.asked_customer(db, [req.id])), "path": [{"code": c, "name": statuses[c].name} for c in path_of(req)],
        "team": {"id": team.id, "name": team.name},
        "assignee": {"id": req.assignee_id, "name": names.get(req.assignee_id)} if req.assignee_id else None,
        "customer": {"id": customer.id, "number": customer.number, "name": customer.name, "kind": customer.kind,
                     "email": customer.email, "phone": customer.phone, "pan": customer.pan, "gstin": customer.gstin},
        "origin": {**origin(req), "name": names.get(req.created_by_id)},
        "answers": req.answers, "urgency": req.urgency, "note": req.note, "submitted_at": req.submitted_at,
        "delivered_at": req.delivered_at, "delivery_message": req.delivery_message, "closed_at": req.closed_at,
        "sla": W.sla_view(req),
        "uses": {"estimate": req.uses_estimate, "advance": req.uses_advance, "review": req.uses_review,
                 "pre_delivery": req.uses_pre_delivery, "final": req.uses_final},
        "documents": await _documents(db, req, names),
        "payments": [payment_out(p) for p in payments],
        "current_payment_id": payment.id if payment else None,
        "work_items": [{
            "id": i.id, "name": i.name, "sort": i.sort, "checklist": i.checklist, "state": i.state, "remarks": i.remarks,
            "completed_by": names.get(i.completed_by_id), "completed_at": i.completed_at,
            "files": [{**file_out(f), "link_id": link.id, "doc_type": link.doc_type, "delivered": link.delivered,
                       "uploaded_by": names.get(f.uploaded_by_id)} for link, f in item_files[i.id]],
        } for i in items],
        "tickets": await _tickets(db, req, customer=False),
        "history": [{"at": e.created_at, "summary": e.summary, "by": e.actor_label} for e in events],
        "me": {"is_agent": is_agent, "is_lead": is_lead, "in_team": req.team_id in actor.team_ids and actor.can(P.WORK),
               "finance": actor.can(P.PAYMENTS), "reviewer": actor.can(P.REVIEW) and req.assignee_id != actor.id},
        "team_members": members, "reviewers": reviewers, "agent_moves": agent_moves, "doc_types": W.DOC_TYPES,
    }


async def customer_detail(db: AsyncSession, req: ServiceRequest) -> dict:
    statuses = await S.all_statuses(db)
    status = statuses[req.status_code]
    payment = await W.current_payment(db, req)
    payments = (await db.execute(select(Payment).where(Payment.request_id == req.id)
                                 .order_by(Payment.requested_at))).scalars().all()
    delivered = (await db.execute(
        select(StoredFile, WorkItemFile.doc_type).join(WorkItemFile, WorkItemFile.file_id == StoredFile.id)
        .join(WorkItem, WorkItem.id == WorkItemFile.work_item_id)
        .where(WorkItem.request_id == req.id, WorkItemFile.delivered.is_(True)).order_by(StoredFile.uploaded_at)
    )).all()
    events = (await db.execute(select(AuditEvent).where(AuditEvent.request_id == req.id,
                                                        AuditEvent.customer_visible.is_(True))
                               .order_by(AuditEvent.created_at.desc()))).scalars().all()
    own = set((await db.execute(select(CustomerUser.user_id).where(CustomerUser.customer_id == req.customer_id))).scalars())
    pend = W.pending_with(req, status, payment, req.id in await W.asked_customer(db, [req.id]))
    docs = await _documents(db, req, {})
    for d in docs:
        d.pop("reviewed_by")
    path = path_of(req)
    return {
        "id": req.id, "number": req.number, "service_name": req.service_name,
        "status": {"code": status.code, "label": status.customer_label},
        "origin": origin(req), "waiting_on_you": pend == "customer",
        "path": [{"code": c, "label": statuses[c].customer_label if c != S.SUBMITTED else "Received"} for c in path],
        "answers": req.answers, "urgency": req.urgency, "note": req.note, "submitted_at": req.submitted_at,
        "delivered_at": req.delivered_at, "delivery_message": req.delivery_message, "closed_at": req.closed_at,
        "can_upload": req.status_code not in S.CLOSED and req.delivered_at is None,
        "documents": docs,
        "payments": [payment_out(p) for p in payments],
        "current_payment_id": payment.id if payment else None,
        "deliverables": [{**file_out(f), "doc_type": t} for f, t in delivered],
        "tickets": await _tickets(db, req, customer=True),
        "timeline": [{"at": e.created_at, "summary": e.summary,
                      "by": "You" if e.actor_id in own else settings.firm_name} for e in events],
    }


# ---------------------------------------------------------------- lists

async def staff_rows(db: AsyncSession, reqs: list[ServiceRequest]) -> list[dict]:
    if not reqs:
        return []
    statuses = await S.all_statuses(db)
    ids = [r.id for r in reqs]
    customers = dict((await db.execute(select(Customer.id, Customer.name).where(
        Customer.id.in_({r.customer_id for r in reqs})))).all())
    teams = dict((await db.execute(select(Team.id, Team.name).where(Team.id.in_({r.team_id for r in reqs})))).all())
    names = await _names(db, [i for r in reqs for i in (r.assignee_id, r.created_by_id)])
    open_payments = {p.request_id: p for p in (await db.execute(select(Payment).where(
        Payment.request_id.in_(ids), Payment.state != "confirmed"))).scalars()
        if S.PAYMENT_STAGE.get(next(r.status_code for r in reqs if r.id == p.request_id)) == p.stage}
    tickets = dict((await db.execute(select(Ticket.request_id, func.count()).where(
        Ticket.request_id.in_(ids), Ticket.state != "closed").group_by(Ticket.request_id))).all())
    asked = await W.asked_customer(db, ids)
    out = []
    for r in reqs:
        st = statuses[r.status_code]
        out.append({"id": r.id, "number": r.number, "service_name": r.service_name, "customer": customers.get(r.customer_id),
                    "status": {"code": st.code, "name": st.name, "kind": st.kind},
                    "pending_with": W.pending_with(r, st, open_payments.get(r.id), r.id in asked),
                    "team": teams.get(r.team_id), "assignee": names.get(r.assignee_id), "assignee_id": r.assignee_id,
                    "origin": {**origin(r), "name": names.get(r.created_by_id)},
                    "submitted_at": r.submitted_at, "updated_at": r.updated_at, "sla": W.sla_view(r),
                    "open_tickets": tickets.get(r.id, 0)})
    return out


async def customer_rows(db: AsyncSession, reqs: list[ServiceRequest]) -> list[dict]:
    if not reqs:
        return []
    statuses = await S.all_statuses(db)
    ids = [r.id for r in reqs]
    pays = defaultdict(list)
    for p in (await db.execute(select(Payment).where(Payment.request_id.in_(ids), Payment.state != "confirmed"))).scalars():
        pays[p.request_id].append(p)
    asks = dict((await db.execute(select(Ticket.request_id, func.count()).where(
        Ticket.request_id.in_(ids), Ticket.kind == "external", Ticket.state == "pending_customer")
        .group_by(Ticket.request_id))).all())
    out = []
    for r in reqs:
        st = statuses[r.status_code]
        stage = S.PAYMENT_STAGE.get(r.status_code)
        due = next((p for p in pays[r.id] if p.stage == stage and p.state == "requested"), None)
        out.append({"id": r.id, "number": r.number, "service_name": r.service_name,
                    "status": {"code": st.code, "label": st.customer_label}, "origin": origin(r),
                    "closed": r.status_code in S.CLOSED, "submitted_at": r.submitted_at, "updated_at": r.updated_at,
                    "payment_due": str(due.amount) if due and stage != "estimate" else None,
                    "estimate_due": str(due.amount) if due and stage == "estimate" else None, "questions": asks.get(r.id, 0)})
    return out
