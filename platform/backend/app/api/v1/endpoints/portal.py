"""Customer portal API (/portal). Every route needs a customer session and only reaches the
customer's own requests."""

import json
import uuid
from datetime import date

from fastapi import APIRouter, Depends, File, Form, UploadFile
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import customer
from app.api.v1.endpoints.public import Answer, answers_for
from app.core.db import get_db
from app.core.errors import InvalidInput, NotFound
from app.models import Customer, Payment, RequestDocument, Service, ServiceRequest
from app.services import audit, doctypes, views, workflow as W
from app.services.actor import Actor
from app.services.files import save_upload

router = APIRouter(prefix="/portal", tags=["portal"], dependencies=[Depends(customer)])


async def _own(db: AsyncSession, actor: Actor) -> list[ServiceRequest]:
    return (await db.execute(select(ServiceRequest).where(ServiceRequest.customer_id.in_(actor.customer_ids))
                             .order_by(ServiceRequest.created_at.desc()))).scalars().all()


@router.get("/requests")
async def list_requests(actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    return await views.customer_rows(db, await _own(db, actor))


class NewRequest(BaseModel):
    service_id: uuid.UUID
    answers: list[Answer] = []
    urgency: str | None = Field(default=None, max_length=40)
    note: str | None = Field(default=None, max_length=4000)


@router.post("/requests", status_code=201)
async def create_request(data: str = Form(...), files: list[UploadFile] = File(default=[]),
                         file_docs: list[str] = Form(default=[]), file_types: list[str] = Form(default=[]),
                         actor: Actor = Depends(customer),
                         db: AsyncSession = Depends(get_db)):
    try:
        body = NewRequest.model_validate(json.loads(data))
    except (ValueError, ValidationError) as exc:
        raise InvalidInput("Some fields are missing or invalid.") from exc
    if len(files) != len(file_docs):
        raise InvalidInput("Each file must say which document it is.")
    service = await db.get(Service, body.service_id)
    if service is None or not service.deployed:
        raise InvalidInput("Pick a service.")
    answers = await answers_for(db, service, body.answers)
    types = await doctypes.check_uploads(db, service, file_docs, file_types)
    cust = await db.get(Customer, next(iter(actor.customer_ids)))
    req = await W.create_request(db, customer=cust, service=service, created_by=actor.user, answers=answers,
                                 urgency=body.urgency, note=(body.note or "").strip() or None)
    docs = {d.name: d for d in (await db.execute(select(RequestDocument).where(RequestDocument.request_id == req.id))).scalars()}
    for upload, name, t in zip(files, file_docs, types, strict=True):
        doc = docs.get(name)
        if doc is None:
            doc = docs[name] = await doctypes.add_other_document(db, req.id, name, t)
        f = await save_upload(db, upload, uploaded_by=actor.id, request_id=req.id, customer_visible=True)
        await W.attach_document_file(db, doc, f, t)
    audit.record(db, actor, "customer_status", "Request received", request_id=req.id, customer_visible=True)
    audit.record(db, actor, "created", f"Request {req.number} submitted by the customer", request_id=req.id)
    return {"id": req.id, "number": req.number}


@router.get("/requests/{request_id}")
async def get_request(request_id: uuid.UUID, actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    return await views.customer_detail(db, await W.load_for_customer(db, actor, request_id))


@router.post("/requests/{request_id}/documents/{document_id}/files", status_code=201)
async def upload_document(request_id: uuid.UUID, document_id: uuid.UUID, file: UploadFile = File(...),
                          document_type: str = Form(...), actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    req = await W.load_for_customer(db, actor, request_id, lock=True)
    if req.status_code in W.S.CLOSED or req.delivered_at:
        raise InvalidInput("This request is closed for uploads.")
    doc = await db.get(RequestDocument, document_id)
    if doc is None or doc.request_id != req.id:
        raise NotFound("Document not found.")
    accepted = (await doctypes.for_request_documents(db, [doc.id]))[doc.id] or [await doctypes.other_type(db)]
    t = doctypes.pick(doc.name, accepted, document_type)
    f = await save_upload(db, file, uploaded_by=actor.id, request_id=req.id, customer_visible=True)
    await W.attach_document_file(db, doc, f, t)
    audit.record(db, actor, "document", f"Customer uploaded {f.filename} ({t.name}) for {doc.name}", request_id=req.id,
                 customer_visible=True)
    return {"ok": True}


@router.post("/requests/{request_id}/estimate/approve")
async def approve_estimate(request_id: uuid.UUID, actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    req = await W.load_for_customer(db, actor, request_id, lock=True)
    await W.approve_estimate(db, actor, req)
    return {"ok": True}


@router.post("/requests/{request_id}/payments/report")
async def report_payment(request_id: uuid.UUID, mode: str = Form(...), reference: str = Form(..., max_length=100),
                         paid_on: date = Form(...), proof: UploadFile | None = File(default=None),
                         actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    req = await W.load_for_customer(db, actor, request_id, lock=True)
    f = await save_upload(db, proof, uploaded_by=actor.id, request_id=req.id, customer_visible=True) if proof else None
    await W.report_payment(db, actor, req, mode=mode, reference=reference, paid_on=paid_on, proof=f)
    return {"ok": True}


@router.post("/requests/{request_id}/tickets/{ticket_id}/reply")
async def reply(request_id: uuid.UUID, ticket_id: uuid.UUID, body: str = Form("", max_length=4000),
                file: UploadFile | None = File(default=None), actor: Actor = Depends(customer),
                db: AsyncSession = Depends(get_db)):
    req = await W.load_for_customer(db, actor, request_id, lock=True)
    t = await W.ticket_for(db, req, ticket_id, customer=True)
    f = await save_upload(db, file, uploaded_by=actor.id, request_id=req.id, customer_visible=True) if file else None
    await W.customer_reply(db, actor, req, t, body, f)
    return {"ok": True}


@router.get("/payments")
async def payments(actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    """Every payment on the customer's requests: what is due, what is being checked, and history."""
    reqs = {r.id: r for r in await _own(db, actor)}
    if not reqs:
        return []
    rows = (await db.execute(select(Payment).where(Payment.request_id.in_(reqs), Payment.stage != "estimate")
                             .order_by(Payment.requested_at.desc()))).scalars().all()
    return [{**views.payment_out(p), "request": {"id": p.request_id, "number": reqs[p.request_id].number,
                                                 "service_name": reqs[p.request_id].service_name}} for p in rows]
