"""Staff workspace API (/work): agents, Finance and reviewers on one request screen."""

import uuid
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import and_, func, or_, select, true
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import staff
from app.core.config import settings
from app.core.db import get_db
from app.core.errors import Forbidden, InvalidInput, NotFound
from app.models import CustomerUser, Payment, RequestDocument, ServiceRequest, User, WorkItemFile
from app.services import audit, customers, doctypes, email, intake, permissions as P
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

def _in_view(actor: Actor, view: str):
    """The condition for the requests in one of the lists, closed ones included."""
    if view == "my":
        # What this person has to act on, whatever their role: requests allocated to them, unallocated ones they allocate
        # (a lead's teams, or every team with view_all), payments for Finance and reviews for reviewers.
        to_allocate = and_(ServiceRequest.assignee_id.is_(None), ServiceRequest.status_code.not_in(S.CLOSED))
        if not actor.can(P.VIEW_ALL):
            to_allocate = and_(to_allocate, ServiceRequest.team_id.in_(actor.lead_team_ids))
        mine = [ServiceRequest.assignee_id == actor.id, to_allocate]
        if actor.can(P.PAYMENTS):
            mine.append(ServiceRequest.status_code.in_(S.PAYMENT_STAGE))
        if actor.can(P.REVIEW):
            mine.append(and_(ServiceRequest.status_code == S.REVIEW,
                             or_(ServiceRequest.assignee_id.is_(None), ServiceRequest.assignee_id != actor.id)))
        return or_(*mine)
    if view == "team":
        return ServiceRequest.team_id.in_(actor.team_ids)
    if view == "all":
        if not actor.can(P.VIEW_ALL):
            raise Forbidden("You can only see your teams' requests.")
        return true()
    raise InvalidInput("Unknown view.")


@router.get("/requests")
async def list_requests(view: str = "my", include_closed: bool = False, actor: Actor = Depends(staff),
                        db: AsyncSession = Depends(get_db)):
    q = select(ServiceRequest).where(_in_view(actor, view))
    if not include_closed:
        q = q.where(ServiceRequest.status_code.not_in(S.CLOSED))
    reqs = (await db.execute(q.order_by(ServiceRequest.submitted_at.desc()).limit(500))).scalars().all()
    return await views.staff_rows(db, reqs)


@router.get("/counts")
async def counts(actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    """Open requests in each list, for the menu."""
    out = {}
    for view in ("my", "team", "all"):
        if view == "all" and not actor.can(P.VIEW_ALL):
            out[view] = 0
            continue
        out[view] = (await db.execute(select(func.count()).select_from(ServiceRequest).where(
            _in_view(actor, view), ServiceRequest.status_code.not_in(S.CLOSED)))).scalar_one()
    return out


class NewCustomerRequest(intake.NewRequest):
    customer_id: uuid.UUID
    source: str


@router.post("/requests", status_code=201)
async def create_request(tasks: BackgroundTasks, data: str = Form(...), files: list[UploadFile] = File(default=[]),
                         file_docs: list[str] = Form(default=[]), file_types: list[str] = Form(default=[]),
                         actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    """Staff create a request the customer sent by email, phone or WhatsApp. It shows in the customer's portal like their own."""
    body = intake.parse(NewCustomerRequest, data)
    customer = await customers.load(db, actor, body.customer_id, edit=True)
    req = await intake.submit(db, actor, customer, body, files, file_docs, file_types, source=body.source)
    await _tell_customer(db, tasks, req, "request created for you",
                         f"We have created request {req.number} for {req.service_name}, as you asked us "
                         f"(received by: {customers.SOURCES[body.source]}).\n\nIf you did not ask for this, please tell us straight away.")
    # The service may belong to another team, whose requests this person cannot open.
    return {"id": req.id, "number": req.number, "can_open": W.staff_can_view(actor, req)}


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


@router.post("/requests/{request_id}/documents/{document_id}/files", status_code=201)
async def add_received_document(request_id: uuid.UUID, document_id: uuid.UUID, file: UploadFile = File(...),
                                document_type: str = Form(...), source: str = Form(...), actor: Actor = Depends(staff),
                                db: AsyncSession = Depends(get_db)):
    """The agent adds a file the customer sent outside the portal (WhatsApp, email, on paper)."""
    req = await _req(db, actor, request_id)
    W.ensure_agent(actor, req)
    if req.status_code in S.CLOSED or req.delivered_at:
        raise InvalidInput("This request is closed for uploads.")
    how = customers.check_source(source)
    doc = await db.get(RequestDocument, document_id)
    if doc is None or doc.request_id != req.id:
        raise NotFound("Document not found.")
    accepted = (await doctypes.for_request_documents(db, [doc.id]))[doc.id] or [await doctypes.other_type(db)]
    t = doctypes.pick(doc.name, accepted, document_type)
    f = await save_upload(db, file, uploaded_by=actor.id, request_id=req.id, customer_visible=True)
    await W.attach_document_file(db, doc, f, t)
    audit.record(db, actor, "document", f"Added {f.filename} ({t.name}) for {doc.name}, received by {how}", request_id=req.id,
                 customer_visible=True)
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
    if p.stage == "estimate":
        await _tell_customer(db, tasks, req, "estimate for your approval", f"Our estimate for {req.service_name} is ₹{p.amount:,.2f}."
                             + (f"\n\n{p.note}" if p.note else "") + "\n\nPlease approve it in the portal. No payment is needed at this step.")
        return {"ok": True}
    await _tell_customer(db, tasks, req, "payment due", f"Please pay ₹{p.amount:,.2f} for {req.service_name}."
                         + (f"\n\n{p.note}" if p.note else "") + "\n\nRecord the payment in the portal once it is made.")
    return {"ok": True}


async def _acknowledge(db: AsyncSession, tasks: BackgroundTasks, req: ServiceRequest, p: Payment) -> None:
    await _tell_customer(db, tasks, req, "payment received",
                         f"Thank you. We have received your payment of ₹{p.amount:,.2f} for {req.service_name} "
                         f"({W.PAY_MODES[p.mode]} {p.reference}).")


@router.post("/requests/{request_id}/payments/confirm")
async def confirm_payment(request_id: uuid.UUID, tasks: BackgroundTasks, actor: Actor = Depends(staff),
                          db: AsyncSession = Depends(get_db)):
    """Finance acknowledges the payment the customer recorded; the request moves on."""
    req = await _req(db, actor, request_id)
    await _acknowledge(db, tasks, req, await W.confirm_payment(db, actor, req))
    return {"ok": True}


@router.post("/requests/{request_id}/payments/record")
async def record_payment(request_id: uuid.UUID, tasks: BackgroundTasks, mode: str = Form(...),
                         reference: str = Form(..., max_length=100), paid_on: date = Form(...), source: str = Form(...),
                         proof: UploadFile | None = File(default=None), actor: Actor = Depends(staff),
                         db: AsyncSession = Depends(get_db)):
    """A payment the customer told us about outside the portal, already seen in the bank."""
    req = await _req(db, actor, request_id)
    W.ensure_finance(actor)
    how = customers.check_source(source)
    f = await save_upload(db, proof, uploaded_by=actor.id, request_id=req.id, customer_visible=True) if proof else None
    await _acknowledge(db, tasks, req, await W.record_payment(db, actor, req, mode=mode, reference=reference, paid_on=paid_on,
                                                              proof=f, how=how))
    return {"ok": True}


class EstimateApprovedIn(BaseModel):
    source: str


@router.post("/requests/{request_id}/estimate/approved")
async def estimate_approved(request_id: uuid.UUID, body: EstimateApprovedIn, tasks: BackgroundTasks,
                            actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    """The customer approved the estimate outside the portal; Finance records it and the customer gets an email saying so."""
    req = await _req(db, actor, request_id)
    how = customers.check_source(body.source)
    p = await W.approve_estimate(db, actor, req, how)
    await _tell_customer(db, tasks, req, "estimate approved",
                         f"We have recorded your approval of the estimate of ₹{p.amount:,.2f} for {req.service_name}, given by {how}."
                         "\n\nIf you did not approve it, please tell us straight away.")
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
