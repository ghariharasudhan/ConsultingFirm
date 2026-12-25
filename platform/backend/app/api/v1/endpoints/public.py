"""Public endpoints (no session): website enquiries and new-customer registrations."""

import json
import logging
import re
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Request, UploadFile
from pydantic import BaseModel, EmailStr, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.db import get_db, utcnow
from app.core.errors import InvalidInput
from app.core.throttle import throttle
from app.models import Enquiry, Registration, RegistrationDocument, Role, Service, ServiceField, User, UserRole
from app.services import accounts, doctypes, email, permissions as P
from app.services.counters import next_registration_number
from app.services.files import save_upload
from app.services.registrations import ensure_email_free

router = APIRouter(prefix="/public", tags=["public"])
log = logging.getLogger("app.public")

PAN_RE = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
GSTIN_RE = re.compile(r"^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]Z[0-9A-Z]$")


def _ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


async def _emails_with(db: AsyncSession, permission: str) -> list[str]:
    rows = (await db.execute(select(User.email, Role.permissions).join(UserRole, UserRole.user_id == User.id)
                             .join(Role, Role.id == UserRole.role_id).where(User.is_active.is_(True)))).all()
    return sorted({e for e, perms in rows if permission in (perms or [])})


class EnquiryIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=30)
    company: str | None = Field(default=None, max_length=200)
    service_id: uuid.UUID | None = None
    message: str = Field(min_length=5, max_length=4000)
    website: str | None = Field(default=None, max_length=200)  # honeypot: humans never see or fill it


@router.post("/enquiries", status_code=201)
async def create_enquiry(body: EnquiryIn, request: Request, tasks: BackgroundTasks, db: AsyncSession = Depends(get_db)):
    ip = _ip(request)
    if body.website:
        log.info("Dropped bot enquiry from %s", ip)
        return {"ok": True}
    throttle(f"enquiry:{ip}", limit=5, window_s=600, message="Too many messages. Please try again in a few minutes.")
    svc = await db.get(Service, body.service_id) if body.service_id else None
    e = Enquiry(name=body.name.strip(), email=body.email, phone=body.phone, company=body.company,
                service_id=svc.id if svc else None, message=body.message.strip(), source_ip=ip, created_at=utcnow())
    db.add(e)
    for to in await _emails_with(db, P.APPROVE_CUSTOMERS):
        email.send(tasks, to, f"Website enquiry from {e.name}",
                   f"{e.name} <{e.email}> {e.phone or ''}\n{e.company or ''}\nService: {svc.name if svc else 'General'}"
                   f"\n\n{e.message}")
    return {"ok": True}


class Answer(BaseModel):
    field_id: uuid.UUID
    value: str = Field(max_length=500)


class RegistrationIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=200)
    email: EmailStr
    phone: str = Field(min_length=8, max_length=30)
    customer_kind: str = Field(pattern="^(business|individual|trust)$")
    business_name: str | None = Field(default=None, max_length=200)
    business_type: str | None = Field(default=None, max_length=60)
    pan: str | None = Field(default=None, max_length=10)
    gstin: str | None = Field(default=None, max_length=15)
    city: str | None = Field(default=None, max_length=100)
    state_name: str | None = Field(default=None, max_length=60)
    service_id: uuid.UUID
    answers: list[Answer] = []
    urgency: str | None = Field(default=None, max_length=40)
    note: str | None = Field(default=None, max_length=4000)
    accept_terms: bool


async def answers_for(db: AsyncSession, service: Service, given: list[Answer]) -> list[dict]:
    """Check the answers against the service's questions; returns [{label, value}] in question order."""
    by_id = {a.field_id: a.value.strip() for a in given}
    out = []
    for f in (await db.execute(select(ServiceField).where(ServiceField.service_id == service.id)
                               .order_by(ServiceField.sort))).scalars():
        value = by_id.get(f.id, "")
        if f.required and not value:
            raise InvalidInput(f"Answer “{f.label}”.")
        if value and f.kind == "choice" and value not in (f.options or []):
            raise InvalidInput(f"Pick one of the options for “{f.label}”.")
        if value:
            out.append({"label": f.label, "value": value})
    return out


@router.post("/registrations", status_code=201)
async def register(request: Request, tasks: BackgroundTasks, data: str = Form(...),
                   files: list[UploadFile] = File(default=[]), file_docs: list[str] = Form(default=[]),
                   file_types: list[str] = Form(default=[]),
                   db: AsyncSession = Depends(get_db)):
    """A new customer's registration with their first request and its documents. It waits for approval."""
    throttle(f"register:{_ip(request)}", limit=5, window_s=3600,
             message="Too many registrations from here. Please try again later.")
    try:
        body = RegistrationIn.model_validate(json.loads(data))
    except (ValueError, ValidationError) as exc:
        raise InvalidInput("Some fields are missing or invalid.") from exc
    if not body.accept_terms:
        raise InvalidInput("Accept the terms to continue.")
    if len(files) != len(file_docs):
        raise InvalidInput("Each file must say which document it is.")
    pan = (body.pan or "").strip().upper() or None
    gstin = (body.gstin or "").strip().upper() or None
    if pan and not PAN_RE.match(pan):
        raise InvalidInput("PAN should look like ABCDE1234F.")
    if gstin and not GSTIN_RE.match(gstin):
        raise InvalidInput("GSTIN should have 15 characters, like 33ABCDE1234F1Z5.")
    if body.customer_kind != "individual" and not (body.business_name or "").strip():
        raise InvalidInput("Enter the business or trust name.")
    service = await db.get(Service, body.service_id)
    if service is None or not service.deployed:
        raise InvalidInput("Pick a service.")
    address = accounts.normalise_email(body.email)
    await ensure_email_free(db, address)
    answers = await answers_for(db, service, body.answers)
    types = await doctypes.check_uploads(db, service, file_docs, file_types)

    now = utcnow()
    reg = Registration(number=await next_registration_number(db, now.date()), full_name=body.full_name.strip(),
                       email=address, phone=body.phone.strip(), customer_kind=body.customer_kind,
                       business_name=(body.business_name or "").strip() or None, business_type=body.business_type,
                       pan=pan, gstin=gstin, city=body.city, state_name=body.state_name, service_id=service.id,
                       answers=answers, urgency=body.urgency, note=(body.note or "").strip() or None, created_at=now)
    db.add(reg)
    await db.flush()
    for upload, name, t in zip(files, file_docs, types, strict=True):
        f = await save_upload(db, upload, uploaded_by=None, registration_id=reg.id, customer_visible=True)
        db.add(RegistrationDocument(registration_id=reg.id, name=name, document_type_id=t.id, file_id=f.id))
    email.send(tasks, reg.email, f"We received your registration {reg.number}",
               f"Hello {reg.full_name},\n\nThank you. Your registration {reg.number} for {service.name} is with our team "
               "for approval. Once approved you will get an email to set your password.")
    for to in await _emails_with(db, P.APPROVE_CUSTOMERS):
        email.send(tasks, to, f"New customer to approve: {reg.full_name}", f"{reg.number} · {service.name}\n"
                   f"{settings.frontend_base_url}/work/approvals")
    return {"number": reg.number, "email": reg.email}
