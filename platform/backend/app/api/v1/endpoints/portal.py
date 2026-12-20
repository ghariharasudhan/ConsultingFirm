"""Customer portal API (/portal). Every route requires a customer session and
is scoped to the customer's own organisations."""

import uuid
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, File, Form, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import customer
from app.core.db import get_db
from app.core.errors import NotFound
from app.models import (
    Estimate, Invoice, Organisation, OrgMember, Query, RequestDocument, ServiceRequest, User,
)
from app.models.enums import RequestStatus
from app.services import billing, views, workflow
from app.services.access import get_request, scope_requests
from app.services.actor import Actor

router = APIRouter(prefix="/portal", tags=["portal"])


class NewRequest(BaseModel):
    service_id: uuid.UUID
    org_id: uuid.UUID | None = None
    priority: str = Field(default="normal", pattern="^(normal|urgent)$")
    financial_year: str | None = Field(default=None, max_length=9)
    period: str | None = Field(default=None, max_length=40)
    description: str | None = Field(default=None, max_length=4000)


class DraftUpdate(BaseModel):
    priority: str | None = Field(default=None, pattern="^(normal|urgent)$")
    financial_year: str | None = Field(default=None, max_length=9)
    period: str | None = Field(default=None, max_length=40)
    description: str | None = Field(default=None, max_length=4000)


class Decision(BaseModel):
    reason: str | None = Field(default=None, max_length=2000)


async def _my_requests(db, actor) -> list[ServiceRequest]:
    stmt = scope_requests(select(ServiceRequest), actor).order_by(ServiceRequest.updated_at.desc())
    return list((await db.execute(stmt)).scalars())


@router.get("/dashboard")
async def dashboard(actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    reqs = await _my_requests(db, actor)
    rows = await views.customer_request_rows(db, reqs)
    invoices = await views.invoices_for_requests(db, [r.id for r in reqs]) if reqs else []
    open_invoices = [i for i in invoices if Decimal(i["outstanding"]) > 0]
    return {
        "counts": {
            "active": sum(1 for r in rows if r["raw_status"] in {"submitted", "in_progress"}),
            "action_needed": sum(1 for r in rows if r["action_needed"] and r["raw_status"] != "draft"),
            "drafts": sum(1 for r in rows if r["raw_status"] == "draft"),
            "completed": sum(1 for r in rows if r["raw_status"] in {"delivered", "closed"}),
            "amount_due": str(sum((Decimal(i["outstanding"]) for i in open_invoices), Decimal("0"))),
        },
        "action_needed": [r for r in rows if r["action_needed"]][:6],
        "recent": rows[:6],
        "open_invoices": open_invoices[:5],
    }


@router.get("/requests")
async def list_requests(actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    return await views.customer_request_rows(db, await _my_requests(db, actor))


@router.post("/requests", status_code=201)
async def create_request(body: NewRequest, actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    org_id = body.org_id or next(iter(actor.org_ids), None)
    req = await workflow.create_draft(db, actor, service_id=body.service_id, org_id=org_id, priority=body.priority,
                                      financial_year=body.financial_year, period=body.period,
                                      description=body.description)
    await db.flush()
    return {"id": str(req.id), "number": req.number}


@router.get("/requests/{request_id}")
async def request_detail(request_id: uuid.UUID, actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    return await views.customer_request_detail(db, await get_request(db, actor, request_id))


@router.patch("/requests/{request_id}")
async def update_request(request_id: uuid.UUID, body: DraftUpdate, actor: Actor = Depends(customer),
                         db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    await workflow.update_draft(db, actor, req, **body.model_dump())
    return {"ok": True}


@router.post("/requests/{request_id}/submit")
async def submit_request(request_id: uuid.UUID, actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    await workflow.submit(db, actor, req)
    return {"ok": True}


@router.post("/requests/{request_id}/cancel")
async def cancel_request(request_id: uuid.UUID, body: Decision, actor: Actor = Depends(customer),
                         db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    await workflow.cancel(db, actor, req, body.reason)
    return {"ok": True}


@router.post("/requests/{request_id}/documents/{document_id}/files", status_code=201)
async def upload_document(request_id: uuid.UUID, document_id: uuid.UUID, file: UploadFile = File(...),
                          actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    doc = await db.get(RequestDocument, document_id)
    if doc is None:
        raise NotFound("Document not found.")
    df = await workflow.upload_document(db, actor, req, doc, file.file, file.filename or "file", file.content_type)
    return {"id": str(df.id), "version": df.version}


@router.post("/requests/{request_id}/queries/{query_id}/reply", status_code=201)
async def reply_query(request_id: uuid.UUID, query_id: uuid.UUID, body: str = Form(""),
                      files: list[UploadFile] = File(default=[]), actor: Actor = Depends(customer),
                      db: AsyncSession = Depends(get_db)):
    req = await get_request(db, actor, request_id, for_update=True)
    q = await db.get(Query, query_id)
    if q is None:
        raise NotFound("Query not found.")
    await workflow.reply_to_query(db, actor, req, q, body,
                                  [(f.file, f.filename or "file", f.content_type) for f in files])
    return {"ok": True}


async def _estimate(db, actor, request_id, estimate_id) -> tuple[ServiceRequest, Estimate]:
    req = await get_request(db, actor, request_id, for_update=True)
    est = await db.get(Estimate, estimate_id)
    if est is None or est.request_id != req.id:
        raise NotFound("Estimate not found.")
    return req, est


@router.post("/requests/{request_id}/estimates/{estimate_id}/approve")
async def approve_estimate(request_id: uuid.UUID, estimate_id: uuid.UUID, actor: Actor = Depends(customer),
                           db: AsyncSession = Depends(get_db)):
    req, est = await _estimate(db, actor, request_id, estimate_id)
    await billing.decide_estimate(db, actor, req, est, approve=True, reason=None)
    return {"ok": True}


@router.post("/requests/{request_id}/estimates/{estimate_id}/reject")
async def reject_estimate(request_id: uuid.UUID, estimate_id: uuid.UUID, body: Decision,
                          actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    req, est = await _estimate(db, actor, request_id, estimate_id)
    await billing.decide_estimate(db, actor, req, est, approve=False, reason=body.reason)
    return {"ok": True}


@router.get("/invoices")
async def invoices(actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    reqs = await _my_requests(db, actor)
    numbers = {str(r.id): r.number for r in reqs}
    rows = await views.invoices_for_requests(db, [r.id for r in reqs]) if reqs else []
    for r in rows:
        r["request_number"] = numbers.get(r["request_id"])
    return rows


@router.post("/invoices/{invoice_id}/payments", status_code=201)
async def submit_payment(invoice_id: uuid.UUID, amount: Decimal = Form(...), paid_on: date = Form(...),
                         mode: str = Form(..., pattern="^(bank_transfer|upi|cheque|card|cash)$"),
                         reference: str | None = Form(None), proof: UploadFile | None = File(None),
                         actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    inv = await billing.get_invoice(db, actor, invoice_id)
    req = await db.get(ServiceRequest, inv.request_id)
    att = None
    if proof is not None and proof.filename:
        att = await workflow.attach_payment_proof(db, actor, req, proof.file, proof.filename, proof.content_type)
    p = await billing.submit_payment_proof(db, actor, inv, amount=amount, paid_on=paid_on, mode=mode,
                                           reference=reference, proof_attachment_id=att.id if att else None)
    return {"id": str(p.id)}


@router.get("/organisation")
async def organisation(actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    out = []
    for org_id in actor.org_ids:
        o = await db.get(Organisation, org_id)
        members = (await db.execute(
            select(User, OrgMember.is_admin).join(OrgMember, OrgMember.user_id == User.id)
            .where(OrgMember.org_id == org_id).order_by(User.full_name)
        )).all()
        out.append({"id": str(o.id), "name": o.name, "kind": o.kind, "pan": o.pan, "gstin": o.gstin,
                    "email": o.email, "phone": o.phone, "address": o.address,
                    "is_admin": org_id in actor.admin_org_ids,
                    "members": [{"id": str(u.id), "name": u.full_name, "email": u.email, "is_admin": adm}
                                for u, adm in members]})
    return out
