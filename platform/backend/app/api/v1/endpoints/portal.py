"""Customer portal API (/portal). Every route needs a customer session and only reaches the
customer's own requests."""

import uuid
from datetime import date

from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import customer
from app.core.db import get_db
from app.core.errors import InvalidInput, NotFound
from app.models import Customer, Payment, RequestDocument, ServiceRequest
from app.services import audit, doctypes, intake, views, workflow as W
from app.services.actor import Actor
from app.services.files import save_upload

router = APIRouter(prefix="/portal", tags=["portal"], dependencies=[Depends(customer)])


async def _own(db: AsyncSession, actor: Actor) -> list[ServiceRequest]:
    return (await db.execute(select(ServiceRequest).where(ServiceRequest.customer_id.in_(actor.customer_ids))
                             .order_by(ServiceRequest.created_at.desc()))).scalars().all()


@router.get("/requests")
async def list_requests(actor: Actor = Depends(customer), db: AsyncSession = Depends(get_db)):
    return await views.customer_rows(db, await _own(db, actor))


@router.post("/requests", status_code=201)
async def create_request(data: str = Form(...), files: list[UploadFile] = File(default=[]),
                         file_docs: list[str] = Form(default=[]), file_types: list[str] = Form(default=[]),
                         actor: Actor = Depends(customer),
                         db: AsyncSession = Depends(get_db)):
    cust = await db.get(Customer, next(iter(actor.customer_ids)))
    req = await intake.submit(db, actor, cust, intake.parse(intake.NewRequest, data), files, file_docs, file_types)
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
