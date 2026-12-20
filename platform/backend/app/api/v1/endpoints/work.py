"""Staff workspace API (/work): team member, reviewer and team lead."""

import uuid
from collections import Counter as Tally
from datetime import date, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, File, Form, Query as Q, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import staff, staff_with
from app.core.db import get_db, utcnow
from app.core.errors import NotFound
from app.models import Estimate, Organisation, Query, RequestDocument, RequestStep, ServiceRequest, TeamMember, User, UserRole
from app.models.enums import RequestStatus, ReviewStatus, StaffRole
from app.services import billing, views, workflow
from app.services.access import ensure_lead, get_request, scope_requests
from app.services.actor import Actor

router = APIRouter(prefix="/work", tags=["work"])
OPEN = [RequestStatus.SUBMITTED, RequestStatus.IN_PROGRESS]


class Seen(BaseModel):
    row_version: int | None = None


class Allocate(Seen):
    assignee_id: uuid.UUID | None = None


class BulkAssign(BaseModel):
    request_ids: list[uuid.UUID] = Field(min_length=1, max_length=100)
    assignee_id: uuid.UUID


class DocDecision(BaseModel):
    note: str | None = Field(default=None, max_length=1000)


class NewDocRequest(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=500)


class Note(BaseModel):
    body: str = Field(min_length=1, max_length=8000)


class Comment(Seen):
    comment: str | None = Field(default=None, max_length=4000)


class EstimateIn(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    discount: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=2)
    tax_rate: Decimal = Field(default=Decimal("18"), ge=0, le=28)
    scope_notes: str | None = Field(default=None, max_length=4000)
    send: bool = True


class InvoiceIn(BaseModel):
    base_amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    tax_rate: Decimal = Field(default=Decimal("18"), ge=0, le=28)
    description: str = Field(min_length=2, max_length=300)
    due_days: int = Field(default=7, ge=0, le=90)


async def _rows(db, actor, stmt) -> list[dict]:
    reqs = list((await db.execute(scope_requests(stmt, actor))).scalars())
    return await views.staff_request_rows(db, reqs)


def _by_due(rows):
    return sorted(rows, key=lambda r: (r["sla"]["due_at"] or "9999", r["priority"] != "urgent"))


# --------------------------------------------------------------------------- lists

@router.get("/summary")
async def summary(actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    team_ids = list(actor.team_ids)
    mine = _by_due(await _rows(db, actor, select(ServiceRequest).where(
        ServiceRequest.assignee_id == actor.id, ServiceRequest.status.in_(OPEN))))
    queue = _by_due(await _rows(db, actor, select(ServiceRequest).where(
        ServiceRequest.team_id.in_(team_ids), ServiceRequest.assignee_id.is_(None),
        ServiceRequest.status == RequestStatus.SUBMITTED))) if team_ids else []
    review = []
    if actor.has(StaffRole.REVIEWER) and team_ids:
        review = [r for r in await _rows(db, actor, select(ServiceRequest).where(
            ServiceRequest.team_id.in_(team_ids), ServiceRequest.review_status == ReviewStatus.PENDING))
            if r["assignee_id"] != str(actor.id)]
    today_end = (utcnow() + timedelta(days=1)).isoformat()
    return {
        "counts": {
            "my_work": len(mine), "queue": len(queue), "pending_review": len(review),
            "waiting_customer": sum(1 for r in mine if r["open_queries"] or r["commercial_status"] == "estimate_sent"),
            "due_today": sum(1 for r in mine if r["sla"]["state"] != "breached" and r["sla"]["due_at"] and r["sla"]["due_at"] < today_end),
            "overdue": sum(1 for r in mine if r["sla"]["state"] == "breached"),
            "returned": sum(1 for r in mine if r["review_status"] == "returned"),
        },
        "my_work": mine[:8], "queue": queue[:8], "review": review[:8],
    }


@router.get("/queue")
async def queue(team_id: uuid.UUID | None = None, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    teams = [team_id] if team_id and team_id in actor.team_ids else list(actor.team_ids)
    if not teams:
        return []
    return _by_due(await _rows(db, actor, select(ServiceRequest).where(
        ServiceRequest.team_id.in_(teams), ServiceRequest.assignee_id.is_(None),
        ServiceRequest.status == RequestStatus.SUBMITTED)))


@router.get("/my")
async def my_work(include_done: bool = False, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    stmt = select(ServiceRequest).where(ServiceRequest.assignee_id == actor.id)
    if not include_done:
        stmt = stmt.where(ServiceRequest.status.in_(OPEN))
    return _by_due(await _rows(db, actor, stmt))


@router.get("/requests")
async def search_requests(
    q: str | None = None, status: str | None = None, team_id: uuid.UUID | None = None,
    assignee_id: str | None = None, sla: str | None = None, limit: int = Q(default=200, le=500),
    actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db),
):
    stmt = select(ServiceRequest).where(ServiceRequest.status != RequestStatus.DRAFT)
    if status == "open":
        stmt = stmt.where(ServiceRequest.status.in_(OPEN))
    elif status:
        stmt = stmt.where(ServiceRequest.status == status)
    if team_id:
        stmt = stmt.where(ServiceRequest.team_id == team_id)
    if assignee_id == "none":
        stmt = stmt.where(ServiceRequest.assignee_id.is_(None))
    elif assignee_id:
        stmt = stmt.where(ServiceRequest.assignee_id == uuid.UUID(assignee_id))
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.join(Organisation, Organisation.id == ServiceRequest.org_id).where(
            or_(ServiceRequest.number.ilike(like), Organisation.name.ilike(like)))
    stmt = stmt.order_by(ServiceRequest.updated_at.desc()).limit(limit)
    rows = await _rows(db, actor, stmt)
    if sla:
        rows = [r for r in rows if r["sla"]["state"] == sla]
    return rows


@router.get("/requests/{request_id}")
async def request_detail(request_id: uuid.UUID, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    return await views.staff_request_detail(db, await get_request(db, actor, request_id), actor.id)


# --------------------------------------------------------------------------- allocation

@router.post("/requests/{request_id}/allocate")
async def allocate(request_id: uuid.UUID, body: Allocate, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    await workflow.allocate(db, actor, req, body.assignee_id, body.row_version)
    return {"ok": True}


@router.post("/requests/bulk-assign")
async def bulk_assign(body: BulkAssign, actor: Actor = Depends(staff_with(StaffRole.TEAM_LEAD)),
                      db: AsyncSession = Depends(get_db)):
    for rid in body.request_ids:
        req = await get_request(db, actor, rid, for_update=True)
        await workflow.allocate(db, actor, req, body.assignee_id)
    return {"ok": True, "count": len(body.request_ids)}


# --------------------------------------------------------------------------- documents

async def _doc(db, req, document_id) -> RequestDocument:
    doc = await db.get(RequestDocument, document_id)
    if doc is None or doc.request_id != req.id:
        raise NotFound("Document not found.")
    return doc


@router.post("/requests/{request_id}/documents/{document_id}/verify")
async def verify_document(request_id: uuid.UUID, document_id: uuid.UUID, body: DocDecision,
                          actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    await workflow.review_document(db, actor, req, await _doc(db, req, document_id), verify=True, note=body.note)
    return {"ok": True}


@router.post("/requests/{request_id}/documents/{document_id}/reject")
async def reject_document(request_id: uuid.UUID, document_id: uuid.UUID, body: DocDecision,
                          actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    await workflow.review_document(db, actor, req, await _doc(db, req, document_id), verify=False, note=body.note)
    return {"ok": True}


@router.post("/requests/{request_id}/documents", status_code=201)
async def request_document(request_id: uuid.UUID, body: NewDocRequest, actor: Actor = Depends(staff),
                           db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    doc = await workflow.request_document(db, actor, req, body.name, body.description)
    return {"id": str(doc.id)}


@router.post("/requests/{request_id}/documents/{document_id}/files", status_code=201)
async def staff_upload(request_id: uuid.UUID, document_id: uuid.UUID, file: UploadFile = File(...),
                       actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    df = await workflow.upload_document(db, actor, req, await _doc(db, req, document_id), file.file,
                                        file.filename or "file", file.content_type)
    return {"id": str(df.id)}


# --------------------------------------------------------------------------- queries & notes

@router.post("/requests/{request_id}/queries", status_code=201)
async def raise_query(request_id: uuid.UUID, subject: str = Form(..., min_length=3, max_length=200),
                      body: str = Form(..., min_length=1, max_length=8000), due_date: date | None = Form(None),
                      files: list[UploadFile] = File(default=[]), actor: Actor = Depends(staff),
                      db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    q = await workflow.raise_query(db, actor, req, subject=subject, body=body, due_date=due_date,
                                   files=[(f.file, f.filename or "file", f.content_type) for f in files])
    return {"id": str(q.id), "number": q.number}


@router.post("/requests/{request_id}/queries/{query_id}/reply", status_code=201)
async def follow_up(request_id: uuid.UUID, query_id: uuid.UUID, body: str = Form(""),
                    files: list[UploadFile] = File(default=[]), actor: Actor = Depends(staff),
                    db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    q = await db.get(Query, query_id)
    if q is None:
        raise NotFound("Query not found.")
    await workflow.reply_to_query(db, actor, req, q, body, [(f.file, f.filename or "file", f.content_type) for f in files])
    return {"ok": True}


@router.post("/requests/{request_id}/queries/{query_id}/close")
async def close_query(request_id: uuid.UUID, query_id: uuid.UUID, actor: Actor = Depends(staff),
                      db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    q = await db.get(Query, query_id)
    if q is None:
        raise NotFound("Query not found.")
    await workflow.close_query(db, actor, req, q)
    return {"ok": True}


@router.post("/requests/{request_id}/notes", status_code=201)
async def add_note(request_id: uuid.UUID, body: Note, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id)
    n = await workflow.add_note(db, actor, req, body.body)
    return {"id": str(n.id)}


# --------------------------------------------------------------------------- workflow & review

async def _step(db, req, step_id) -> RequestStep:
    s = await db.get(RequestStep, step_id)
    if s is None or s.request_id != req.id:
        raise NotFound("Step not found.")
    return s


@router.post("/requests/{request_id}/steps/{step_id}/complete")
async def complete_step(request_id: uuid.UUID, step_id: uuid.UUID, body: Comment, actor: Actor = Depends(staff),
                        db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    await workflow.complete_step(db, actor, req, await _step(db, req, step_id), body.comment, body.row_version)
    return {"ok": True}


@router.post("/requests/{request_id}/steps/{step_id}/reopen")
async def reopen_step(request_id: uuid.UUID, step_id: uuid.UUID, actor: Actor = Depends(staff),
                      db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    await workflow.reopen_step(db, actor, req, await _step(db, req, step_id))
    return {"ok": True}


@router.post("/requests/{request_id}/submit-review")
async def submit_review(request_id: uuid.UUID, body: Comment, actor: Actor = Depends(staff),
                        db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    await workflow.submit_for_review(db, actor, req, body.comment)
    return {"ok": True}


@router.post("/requests/{request_id}/review/approve")
async def review_approve(request_id: uuid.UUID, body: Comment, actor: Actor = Depends(staff_with(StaffRole.REVIEWER)),
                         db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    await workflow.review_decision(db, actor, req, approve=True, comment=body.comment)
    return {"ok": True}


@router.post("/requests/{request_id}/review/return")
async def review_return(request_id: uuid.UUID, body: Comment, actor: Actor = Depends(staff_with(StaffRole.REVIEWER)),
                        db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    await workflow.review_decision(db, actor, req, approve=False, comment=body.comment)
    return {"ok": True}


@router.get("/review/queue")
async def review_queue(actor: Actor = Depends(staff_with(StaffRole.REVIEWER)), db: AsyncSession = Depends(get_db)):
    if not actor.team_ids:
        return []
    rows = await _rows(db, actor, select(ServiceRequest).where(
        ServiceRequest.team_id.in_(actor.team_ids), ServiceRequest.review_status == ReviewStatus.PENDING))
    for r in rows:
        r["is_own_work"] = r["assignee_id"] == str(actor.id)
    return _by_due(rows)


# --------------------------------------------------------------------------- commercial

@router.post("/requests/{request_id}/estimates", status_code=201)
async def create_estimate(request_id: uuid.UUID, body: EstimateIn, actor: Actor = Depends(staff),
                          db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    est = await billing.create_estimate(db, actor, req, amount=body.amount, discount=body.discount,
                                        tax_rate=body.tax_rate, scope_notes=body.scope_notes, send=body.send)
    return {"id": str(est.id), "revision": est.revision}


@router.post("/requests/{request_id}/estimates/{estimate_id}/send")
async def send_estimate(request_id: uuid.UUID, estimate_id: uuid.UUID, actor: Actor = Depends(staff),
                        db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    est = await db.get(Estimate, estimate_id)
    if est is None or est.request_id != req.id:
        raise NotFound("Estimate not found.")
    await billing.send_estimate(db, actor, req, est)
    return {"ok": True}


@router.post("/requests/{request_id}/invoices", status_code=201)
async def create_invoice(request_id: uuid.UUID, body: InvoiceIn, actor: Actor = Depends(staff),
                         db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    inv = await billing.issue_invoice(db, actor, req, base_amount=body.base_amount, tax_rate=body.tax_rate,
                                      description=body.description, due_days=body.due_days)
    return {"id": str(inv.id), "number": inv.number}


# --------------------------------------------------------------------------- delivery

@router.post("/requests/{request_id}/deliverables", status_code=201)
async def add_deliverable(request_id: uuid.UUID, title: str = Form("", max_length=200), file: UploadFile = File(...),
                          actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    d = await workflow.add_deliverable(db, actor, req, title, file.file, file.filename or "file", file.content_type)
    return {"id": str(d.id)}


@router.post("/requests/{request_id}/deliver")
async def deliver(request_id: uuid.UUID, body: Comment, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    await workflow.deliver(db, actor, req, body.comment, body.row_version)
    return {"ok": True}


# --------------------------------------------------------------------------- team lead

@router.get("/team/members")
async def team_members(team_id: uuid.UUID, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    if team_id not in actor.team_ids:
        raise NotFound("Team not found.")
    rows = (await db.execute(
        select(User, TeamMember.is_lead).join(TeamMember, TeamMember.user_id == User.id)
        .where(TeamMember.team_id == team_id, User.is_active.is_(True)).order_by(User.full_name)
    )).all()
    roles: dict[uuid.UUID, list[str]] = {}
    for uid, role in (await db.execute(select(UserRole.user_id, UserRole.role)
                                       .where(UserRole.user_id.in_([u.id for u, _ in rows])))).all():
        roles.setdefault(uid, []).append(role)
    return [{"id": str(u.id), "name": u.full_name, "email": u.email, "is_lead": lead, "roles": sorted(roles.get(u.id, []))}
            for u, lead in rows]


@router.get("/team/dashboard")
async def team_dashboard(team_id: uuid.UUID, actor: Actor = Depends(staff_with(StaffRole.TEAM_LEAD)),
                         db: AsyncSession = Depends(get_db)):
    ensure_lead(actor, team_id)
    rows = await _rows(db, actor, select(ServiceRequest).where(
        ServiceRequest.team_id == team_id, ServiceRequest.status != RequestStatus.DRAFT))
    open_rows = [r for r in rows if r["status"] in {"submitted", "in_progress"}]
    members = await team_members(team_id, actor, db)
    load = Tally(r["assignee_id"] for r in open_rows if r["assignee_id"])
    breached = Tally(r["assignee_id"] for r in open_rows if r["assignee_id"] and r["sla"]["state"] == "breached")
    week_ago = (utcnow() - timedelta(days=7)).isoformat()
    return {
        "counts": {
            "open": len(open_rows), "unassigned": sum(1 for r in open_rows if not r["assignee_id"]),
            "at_risk": sum(1 for r in open_rows if r["sla"]["state"] == "at_risk"),
            "breached": sum(1 for r in open_rows if r["sla"]["state"] == "breached"),
            "pending_review": sum(1 for r in open_rows if r["review_status"] == "pending"),
            "waiting_customer": sum(1 for r in open_rows if r["open_queries"] or r["commercial_status"] == "estimate_sent"),
            "delivered_7d": sum(1 for r in rows if r["status"] in {"delivered", "closed"} and (r["updated_at"] or "") >= week_ago),
        },
        "workload": [{"id": m["id"], "name": m["name"], "open": load.get(m["id"], 0),
                      "breached": breached.get(m["id"], 0)} for m in members],
        "by_status": [{"label": k, "count": v} for k, v in Tally(
            "Unassigned" if not r["assignee_id"] else
            "Awaiting review" if r["review_status"] == "pending" else
            "Waiting on customer" if r["open_queries"] or r["commercial_status"] == "estimate_sent" else
            "In progress" for r in open_rows).most_common()],
        "attention": _by_due([r for r in open_rows if r["sla"]["state"] in {"breached", "at_risk"} or not r["assignee_id"]])[:12],
    }
