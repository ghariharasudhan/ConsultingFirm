"""Customers, for staff: view them, and update what they tell us by phone, WhatsApp or in person."""

import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import staff
from app.core.db import get_db
from app.models import Customer, CustomerUpdate, ServiceRequest
from app.services import customers as C
from app.services import statuses as S
from app.services import views
from app.services.actor import Actor
from app.services.workflow import staff_can_view

router = APIRouter(prefix="/work/customers", tags=["customers"], dependencies=[Depends(staff)])


@router.get("")
async def list_customers(actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(C.visible(actor).order_by(Customer.name))).scalars().all()
    counts = {cid: (total, active) for cid, total, active in (await db.execute(
        select(ServiceRequest.customer_id, func.count(), func.sum(case((ServiceRequest.status_code.not_in(S.CLOSED), 1), else_=0)))
        .group_by(ServiceRequest.customer_id))).all()}
    return [{"id": c.id, "number": c.number, "name": c.name, "kind": c.kind, "email": c.email, "phone": c.phone, "pan": c.pan,
             "gstin": c.gstin, "city": c.city, "state": c.state, "requests": counts.get(c.id, (0, 0))[0],
             "active_requests": counts.get(c.id, (0, 0))[1]} for c in rows]


@router.get("/{customer_id}")
async def get_customer(customer_id: uuid.UUID, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    c = await C.load(db, actor, customer_id)
    user = await C.portal_user(db, c)
    reqs = (await db.execute(select(ServiceRequest).where(ServiceRequest.customer_id == c.id)
                             .order_by(ServiceRequest.submitted_at.desc()))).scalars().all()
    updates = (await db.execute(select(CustomerUpdate).where(CustomerUpdate.customer_id == c.id)
                                .order_by(CustomerUpdate.created_at.desc()))).scalars()
    return {"id": c.id, "number": c.number, "name": c.name, "kind": c.kind, "business_type": c.business_type, "pan": c.pan,
            "gstin": c.gstin, "email": c.email, "phone": c.phone, "city": c.city, "state": c.state, "created_at": c.created_at,
            "contact_name": user.full_name if user else None,
            "login": {"email": user.email, "has_password": bool(user.password_hash), "last_login_at": user.last_login_at} if user else None,
            "can_edit": C.can_edit(actor),
            "requests": await views.staff_rows(db, [r for r in reqs if staff_can_view(actor, r)]),
            "updates": [{"id": u.id, "source": C.SOURCES.get(u.source, u.source), "note": u.note, "changes": u.changes,
                         "by": u.by_label, "at": u.created_at} for u in updates]}


class CustomerIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    contact_name: str | None = Field(default=None, max_length=200)
    kind: str = Field(pattern="^(business|individual|trust)$")
    business_type: str | None = Field(default=None, max_length=60)
    pan: str | None = Field(default=None, max_length=10)
    gstin: str | None = Field(default=None, max_length=15)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=30)
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=60)
    source: str
    note: str | None = Field(default=None, max_length=4000)


@router.put("/{customer_id}")
async def update_customer(customer_id: uuid.UUID, body: CustomerIn, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    c = await C.load(db, actor, customer_id, edit=True)
    await C.update(db, actor, c, body.model_dump(exclude={"source", "note"}), body.source, body.note)
    return {"ok": True}


class NoteIn(BaseModel):
    source: str
    note: str = Field(min_length=2, max_length=4000)


@router.post("/{customer_id}/notes", status_code=201)
async def add_note(customer_id: uuid.UUID, body: NoteIn, actor: Actor = Depends(staff), db: AsyncSession = Depends(get_db)):
    c = await C.load(db, actor, customer_id, edit=True)
    await C.update(db, actor, c, {}, body.source, body.note)
    return {"ok": True}
