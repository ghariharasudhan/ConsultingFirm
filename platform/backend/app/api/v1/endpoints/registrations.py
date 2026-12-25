"""Customer approvals: new-customer registrations waiting for someone with the approval permission."""

import uuid

from fastapi import APIRouter, BackgroundTasks, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import staff_with
from app.core.config import settings
from app.core.db import get_db
from app.core.errors import NotFound
from app.models import DocumentType, Registration, RegistrationDocument, Service, ServiceRequest, StoredFile, User
from app.services import accounts, permissions as P, registrations
from app.services.actor import Actor
from app.services.views import file_out

approver = staff_with(P.APPROVE_CUSTOMERS)
router = APIRouter(prefix="/work/registrations", tags=["registrations"], dependencies=[Depends(approver)])


def _row(r: Registration, service_name: str) -> dict:
    return {"id": r.id, "number": r.number, "state": r.state, "full_name": r.full_name, "email": r.email,
            "customer_kind": r.customer_kind, "business_name": r.business_name, "service_name": service_name,
            "created_at": r.created_at, "decided_at": r.decided_at}


@router.get("")
async def list_registrations(state: str = "pending", db: AsyncSession = Depends(get_db)):
    q = select(Registration, Service.name).join(Service, Service.id == Registration.service_id)
    if state != "all":
        q = q.where(Registration.state == state)
    rows = (await db.execute(q.order_by(Registration.created_at.desc()).limit(500))).all()
    counts = dict((await db.execute(select(Registration.state, func.count()).group_by(Registration.state))).all())
    return {"items": [_row(r, n) for r, n in rows], "counts": counts}


@router.get("/{registration_id}")
async def get_registration(registration_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    r = await db.get(Registration, registration_id)
    if r is None:
        raise NotFound("Registration not found.")
    service = await db.get(Service, r.service_id)
    docs = (await db.execute(select(RegistrationDocument, StoredFile, DocumentType.name)
                             .join(StoredFile, StoredFile.id == RegistrationDocument.file_id)
                             .outerjoin(DocumentType, DocumentType.id == RegistrationDocument.document_type_id)
                             .where(RegistrationDocument.registration_id == r.id).order_by(StoredFile.uploaded_at))).all()
    decided_by = await db.get(User, r.decided_by_id) if r.decided_by_id else None
    req = await db.get(ServiceRequest, r.request_id) if r.request_id else None
    return {**_row(r, service.name), "phone": r.phone, "business_type": r.business_type, "pan": r.pan, "gstin": r.gstin,
            "city": r.city, "state_name": r.state_name, "answers": r.answers, "urgency": r.urgency, "note": r.note,
            "documents": [{"name": d.name, "document_type": t, **file_out(f)} for d, f, t in docs],
            "decided_by": decided_by.full_name if decided_by else None, "reject_reason": r.reject_reason,
            "request": {"id": req.id, "number": req.number} if req else None,
            "email_has_account": r.state == "pending" and await accounts.user_by_email(db, r.email) is not None}


@router.post("/{registration_id}/approve")
async def approve(registration_id: uuid.UUID, tasks: BackgroundTasks, actor: Actor = Depends(approver),
                  db: AsyncSession = Depends(get_db)):
    r = (await db.execute(select(Registration).where(Registration.id == registration_id).with_for_update())).scalar_one_or_none()
    if r is None:
        raise NotFound("Registration not found.")
    link = await registrations.approve(db, actor, r, tasks)
    out = {"request_id": r.request_id}
    if settings.is_dev and settings.email_is_logged:
        out["dev_link"] = link
    return out


class RejectIn(BaseModel):
    reason: str = Field(min_length=5, max_length=1000)


@router.post("/{registration_id}/reject")
async def reject(registration_id: uuid.UUID, body: RejectIn, tasks: BackgroundTasks, actor: Actor = Depends(approver),
                 db: AsyncSession = Depends(get_db)):
    r = (await db.execute(select(Registration).where(Registration.id == registration_id).with_for_update())).scalar_one_or_none()
    if r is None:
        raise NotFound("Registration not found.")
    await registrations.reject(db, actor, r, body.reason, tasks)
    return {"ok": True}
