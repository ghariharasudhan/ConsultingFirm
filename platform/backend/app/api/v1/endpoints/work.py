"""Staff workspace API (/work): agents, Finance and reviewers on one request screen."""

import uuid
from decimal import Decimal

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import staff
from app.core.config import settings
from app.core.db import get_db
from app.core.errors import Forbidden, InvalidInput, NotFound
from app.models import CustomerUser, RequestDocument, ServiceRequest, User, WorkItemFile
from app.services import audit, email, permissions as P
from app.services import statuses as S
from app.services import views, workflow as W
from app.services.actor import Actor
from app.services.files import save_upload

router = APIRouter(prefix="/work", tags=["work"], dependencies=[Depends(staff)])


async def _tell_customer(db: AsyncSession, tasks: BackgroundTasks, req: ServiceRequest, subject: str, body: str) -> None:
    for addr in (await db.execute(select(User.email).join(CustomerUser, CustomerUser.user_id == User.id)
                                  .where(CustomerUser.customer_id == req.customer_id, User.is_active.is_(True)))).scalars():
        email.send(tasks, addr, f"{req.number}: {subject}",
                   f"{body}\n\nOpen your request: {settings.frontend_base_url}/portal/requests/{req.id}")


# ---------------------------------------------------------------- lists

@router.get("/requests")
async def list_requests(view: str = "my", include_closed: bool = False, actor: Actor = Depends(staff),
                        db: AsyncSession = Depends(get_db)):
    q = select(ServiceRequest)
    if view == "my":
        # Also the unallocated ones this person has to allocate: a lead's teams, or every team with view_all.
        to_allocate = and_(ServiceRequest.assignee_id.is_(None), ServiceRequest.status_code.not_in(S.CLOSED))
        if not actor.can(P.VIEW_ALL):
            to_allocate = and_(to_allocate, ServiceRequest.team_id.in_(actor.lead_team_ids))
        q = q.where(or_(ServiceRequest.assignee_id == actor.id, to_allocate))
    elif view == "team":
        if not actor.team_ids:
            return []
        q = q.where(ServiceRequest.team_id.in_(actor.team_ids))
    elif view == "finance":
        if not actor.can(P.PAYMENTS):
            raise Forbidden("Only Finance sees this queue.")
        q = q.where(ServiceRequest.status_code.in_(S.PAYMENT_STAGE))
    elif view == "review":
        if not actor.can(P.REVIEW):
            raise Forbidden("Only reviewers see this queue.")
        q = q.where(ServiceRequest.status_code == S.REVIEW,
                    or_(ServiceRequest.assignee_id.is_(None), ServiceRequest.assignee_id != actor.id))
    elif view == "all":
        if not actor.can(P.VIEW_ALL):
            raise Forbidden("You can only see your teams' requests.")
    else:
        raise InvalidInput("Unknown view.")
    if not include_closed:
        q = q.where(ServiceRequest.status_code.not_in(S.CLOSED))
    reqs = (await db.execute(q.order_by(ServiceRequest.submitted_at.desc()).limit(500))).scalars().all()
    return await views.staff_rows(db, reqs)


@router.get("/requests/{request_id}")
async def get_request(request_id: uuid.UUID, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    return await views.staff_detail(db, actor, await W.load_for_staff(db, actor, request_id))


async def _req(db: AsyncSession, actor: Actor, request_id: uuid.UUID) -> ServiceRequest:
    return await W.load_for_staff(db, actor, request_id, lock=True)


# ---------------------------------------------------------------- intake

class AllocateIn(BaseModel):
    assignee_id: uuid.UUID | None = None


@router.post("/requests/{request_id}/allocate")
async def allocate(request_id: uuid.UUID, body: AllocateIn, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    await W.allocate(db, actor, await _req(db, actor, request_id), body.assignee_id)
    return {"ok": True}


class DocReviewIn(BaseModel):
    state: str


@router.post("/requests/{request_id}/documents/{document_id}/review")
async def review_document(request_id: uuid.UUID, document_id: uuid.UUID, body: DocReviewIn, actor: Actor = Depends(staff),
                          db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    doc = await db.get(RequestDocument, document_id)
    if doc is None or doc.request_id != req.id:
        raise NotFound("Document not found.")
    await W.review_document(db, actor, req, doc, body.state)
    return {"ok": True}


@router.post("/requests/{request_id}/documents-done")
async def documents_done(request_id: uuid.UUID, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    await W.documents_done(db, actor, await _req(db, actor, request_id))
    return {"ok": True}


class ReasonIn(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


@router.post("/requests/{request_id}/cancel")
async def cancel(request_id: uuid.UUID, body: ReasonIn, tasks: BackgroundTasks, actor: Actor = Depends(staff),
                 db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    await W.cancel(db, actor, req, body.reason)
    await _tell_customer(db, tasks, req, "request cancelled", f"Your request {req.number} was cancelled.\n\n{body.reason}")
    return {"ok": True}


class StatusIn(BaseModel):
    code: str
    note: str | None = Field(default=None, max_length=500)


@router.post("/requests/{request_id}/status")
async def change_status(request_id: uuid.UUID, body: StatusIn, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    await W.change_status(db, actor, await _req(db, actor, request_id), body.code, body.note)
    return {"ok": True}


# ---------------------------------------------------------------- payments

class PaymentRequestIn(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    note: str | None = Field(default=None, max_length=500)


@router.post("/requests/{request_id}/payments/request")
async def request_payment(request_id: uuid.UUID, body: PaymentRequestIn, tasks: BackgroundTasks,
                          actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    p = await W.request_payment(db, actor, req, body.amount, body.note)
    await _tell_customer(db, tasks, req, "payment due", f"Please pay ₹{p.amount:,.2f} for {req.service_name}."
                         + (f"\n\n{p.note}" if p.note else "") + "\n\nRecord the payment in the portal once it is made.")
    return {"ok": True}


@router.post("/requests/{request_id}/payments/confirm")
async def confirm_payment(request_id: uuid.UUID, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    await W.confirm_payment(db, actor, await _req(db, actor, request_id))
    return {"ok": True}


class NoteIn(BaseModel):
    note: str = Field(min_length=3, max_length=500)


@router.post("/requests/{request_id}/payments/return")
async def return_payment(request_id: uuid.UUID, body: NoteIn, tasks: BackgroundTasks, actor: Actor = Depends(staff),
                         db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    await W.return_payment(db, actor, req, body.note)
    await _tell_customer(db, tasks, req, "we could not find your payment", body.note)
    return {"ok": True}


# ---------------------------------------------------------------- work items

class ItemPatch(BaseModel):
    checklist: list[bool] | None = None
    remarks: str | None = Field(default=None, max_length=4000)


@router.patch("/requests/{request_id}/work-items/{item_id}")
async def update_item(request_id: uuid.UUID, item_id: uuid.UUID, body: ItemPatch, actor: Actor = Depends(staff),
                      db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    W.ensure_work(actor, req)
    item = await W.item_for(db, req, item_id)
    W.ensure_item_editable(item)
    if body.checklist is not None:
        if len(body.checklist) != len(item.checklist or []):
            raise InvalidInput("The checklist has changed. Refresh and try again.")
        item.checklist = [{"label": c["label"], "done": d} for c, d in zip(item.checklist, body.checklist, strict=True)]
    if body.remarks is not None:
        item.remarks = body.remarks.strip() or None
    return {"ok": True}


@router.post("/requests/{request_id}/work-items/{item_id}/files", status_code=201)
async def add_item_file(request_id: uuid.UUID, item_id: uuid.UUID, file: UploadFile = File(...),
                        doc_type: str = Form(...), actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    W.ensure_work(actor, req)
    item = await W.item_for(db, req, item_id)
    W.ensure_item_editable(item)
    if doc_type not in W.DOC_TYPES:
        raise InvalidInput("Pick a document type.")
    f = await save_upload(db, file, uploaded_by=actor.id, request_id=req.id)
    db.add(WorkItemFile(work_item_id=item.id, file_id=f.id, doc_type=doc_type))
    audit.record(db, actor, "work_item", f"{item.name}: uploaded {f.filename} ({doc_type})", request_id=req.id)
    return {"ok": True}


@router.delete("/requests/{request_id}/work-items/{item_id}/files/{link_id}")
async def remove_item_file(request_id: uuid.UUID, item_id: uuid.UUID, link_id: uuid.UUID, actor: Actor = Depends(staff),
                           db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    W.ensure_work(actor, req)
    item = await W.item_for(db, req, item_id)
    W.ensure_item_editable(item)
    link = await db.get(WorkItemFile, link_id)
    if link is None or link.work_item_id != item.id:
        raise NotFound("File not found.")
    await db.delete(link)
    audit.record(db, actor, "work_item", f"{item.name}: removed a file", request_id=req.id)
    return {"ok": True}


@router.post("/requests/{request_id}/work-items/{item_id}/complete")
async def complete_item(request_id: uuid.UUID, item_id: uuid.UUID, actor: Actor = Depends(staff),
                        db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    await W.complete_item(db, actor, req, await W.item_for(db, req, item_id))
    return {"ok": True}


@router.post("/requests/{request_id}/work-items/{item_id}/reopen")
async def reopen_item(request_id: uuid.UUID, item_id: uuid.UUID, actor: Actor = Depends(staff),
                      db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    await W.reopen_item(db, actor, req, await W.item_for(db, req, item_id))
    return {"ok": True}


# ---------------------------------------------------------------- review and delivery

class ItemsIn(BaseModel):
    item_ids: list[uuid.UUID]


@router.post("/requests/{request_id}/review/send")
async def send_review(request_id: uuid.UUID, body: ItemsIn, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    await W.send_for_review(db, actor, await _req(db, actor, request_id), body.item_ids)
    return {"ok": True}


class DecisionIn(BaseModel):
    approve: bool
    comment: str | None = Field(default=None, max_length=4000)


@router.post("/requests/{request_id}/work-items/{item_id}/decision")
async def decide(request_id: uuid.UUID, item_id: uuid.UUID, body: DecisionIn, actor: Actor = Depends(staff),
                 db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    t = await W.decide_item(db, actor, req, await W.item_for(db, req, item_id), body.approve, body.comment)
    return {"ticket_id": t.id if t else None}


@router.post("/requests/{request_id}/review/finish")
async def finish_review(request_id: uuid.UUID, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    await W.finish_review(db, actor, await _req(db, actor, request_id))
    return {"ok": True}


@router.post("/requests/{request_id}/pre-delivery")
async def pre_delivery(request_id: uuid.UUID, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    await W.request_pre_delivery(db, actor, await _req(db, actor, request_id))
    return {"ok": True}


class DeliverIn(BaseModel):
    file_ids: list[uuid.UUID]  # work item file link ids
    message: str = Field(default="", max_length=4000)


@router.post("/requests/{request_id}/deliver")
async def deliver(request_id: uuid.UUID, body: DeliverIn, tasks: BackgroundTasks, actor: Actor = Depends(staff),
                  db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    await W.deliver(db, actor, req, body.file_ids, body.message)
    await _tell_customer(db, tasks, req, "delivered", (body.message.strip() or f"Your {req.service_name} is ready.")
                         + "\n\nThe files are in the portal.")
    return {"ok": True}


# ---------------------------------------------------------------- tickets

@router.post("/requests/{request_id}/tickets", status_code=201)
async def open_ticket(request_id: uuid.UUID, tasks: BackgroundTasks, kind: str = Form(...),
                      subject: str = Form(..., max_length=200), body: str = Form(..., max_length=4000),
                      document_id: uuid.UUID | None = Form(default=None), work_item_id: uuid.UUID | None = Form(default=None),
                      wait: bool = Form(default=False), file: UploadFile | None = File(default=None),
                      actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    f = await save_upload(db, file, uploaded_by=actor.id, request_id=req.id, customer_visible=kind == "external") \
        if file else None
    t = await W.open_ticket(db, actor, req, kind=kind, subject=subject, body=body, document_id=document_id,
                            work_item_id=work_item_id, wait=wait, file=f)
    if kind == "external":
        await _tell_customer(db, tasks, req, "we have a question", f"{t.subject}\n\n{body.strip()}")
    return {"id": t.id}


@router.post("/requests/{request_id}/tickets/{ticket_id}/reply")
async def reply(request_id: uuid.UUID, ticket_id: uuid.UUID, tasks: BackgroundTasks, body: str = Form(..., max_length=4000),
                file: UploadFile | None = File(default=None), actor: Actor = Depends(staff),
                db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    t = await W.ticket_for(db, req, ticket_id)
    f = await save_upload(db, file, uploaded_by=actor.id, request_id=req.id, customer_visible=t.kind == "external") \
        if file else None
    await W.staff_reply(db, actor, req, t, body, f)
    if t.kind == "external":
        await _tell_customer(db, tasks, req, f"reply on {t.subject}", body.strip())
    return {"ok": True}


class WaitIn(BaseModel):
    on: bool


@router.post("/requests/{request_id}/tickets/{ticket_id}/wait")
async def wait(request_id: uuid.UUID, ticket_id: uuid.UUID, body: WaitIn, actor: Actor = Depends(staff),
               db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    await W.set_waiting(db, actor, req, await W.ticket_for(db, req, ticket_id), body.on)
    return {"ok": True}


@router.post("/requests/{request_id}/tickets/{ticket_id}/close")
async def close(request_id: uuid.UUID, ticket_id: uuid.UUID, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    req = await _req(db, actor, request_id)
    await W.close_ticket(db, actor, req, await W.ticket_for(db, req, ticket_id))
    return {"ok": True}
