"""New-customer registrations. Approval creates the customer, their user ID and the
service request together, in one transaction."""

from fastapi import BackgroundTasks
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.db import utcnow
from app.core.errors import DomainError, InvalidInput
from app.models import (
    Customer, CustomerUser, DocumentType, Registration, RegistrationDocument, RequestDocument, Service, StoredFile, User,
)
from app.services import accounts, audit, doctypes, email, workflow
from app.services.actor import Actor
from app.services.counters import next_customer_number


async def ensure_email_free(db: AsyncSession, address: str) -> None:
    if await accounts.user_by_email(db, address):
        raise DomainError("This email already has an account. Sign in to request a service.", code="email_taken")
    pending = (await db.execute(select(Registration.id).where(
        Registration.email == accounts.normalise_email(address), Registration.state == "pending"))).first()
    if pending:
        raise DomainError("A registration with this email is already waiting for approval.", code="registration_pending")


async def approve(db: AsyncSession, actor: Actor, reg: Registration, tasks: BackgroundTasks) -> str:
    """Returns the set-password link that was emailed."""
    if reg.state != "pending":
        raise DomainError("This registration has already been decided.", code="already_decided")
    if await accounts.user_by_email(db, reg.email):
        raise DomainError("This email already has an account. Reject the registration and ask the customer to sign in.",
                          code="email_taken")
    service = await db.get(Service, reg.service_id)
    now = utcnow()
    is_business = reg.customer_kind != "individual"
    customer = Customer(number=await next_customer_number(db), name=(reg.business_name if is_business else None) or reg.full_name,
                        kind=reg.customer_kind, business_type=reg.business_type, pan=reg.pan, gstin=reg.gstin,
                        email=reg.email, phone=reg.phone, city=reg.city, state=reg.state_name)
    user = User(email=reg.email, full_name=reg.full_name, phone=reg.phone, kind="customer")
    db.add_all([customer, user])
    await db.flush()
    db.add(CustomerUser(customer_id=customer.id, user_id=user.id))
    req = await workflow.create_request(db, customer=customer, service=service, created_by=user, answers=reg.answers,
                                        urgency=reg.urgency, note=reg.note)
    # The documents uploaded with the registration move to the request.
    docs = {d.name: d for d in (await db.execute(select(RequestDocument).where(RequestDocument.request_id == req.id))).scalars()}
    for rd in (await db.execute(select(RegistrationDocument).where(RegistrationDocument.registration_id == reg.id))).scalars():
        f = await db.get(StoredFile, rd.file_id)
        f.request_id, f.uploaded_by_id = req.id, user.id
        t = await db.get(DocumentType, rd.document_type_id) if rd.document_type_id else await doctypes.other_type(db)
        doc = docs.get(rd.name)
        if doc is None:
            doc = docs[rd.name] = await doctypes.add_other_document(db, req.id, rd.name, t)
        await workflow.attach_document_file(db, doc, f, t)
    reg.state, reg.decided_by_id, reg.decided_at = "approved", actor.id, now
    reg.customer_id, reg.request_id = customer.id, req.id
    audit.record(db, actor, "registration", f"Registration {reg.number} approved: {customer.number}, {req.number}",
                 request_id=req.id)
    audit.record(db, None, "customer_status", "Request received", request_id=req.id, customer_visible=True)
    link = await accounts.password_link(db, user, "set")
    accounts.send_set_password(
        tasks, user, link,
        f"Your registration is approved. Your customer number is {customer.number} and your request "
        f"{req.number} ({req.service_name}) is with our team.")
    return link


async def reject(db: AsyncSession, actor: Actor, reg: Registration, reason: str, tasks: BackgroundTasks) -> None:
    if reg.state != "pending":
        raise DomainError("This registration has already been decided.", code="already_decided")
    if len(reason.strip()) < 5:
        raise InvalidInput("Give the customer a reason.")
    reg.state, reg.decided_by_id, reg.decided_at, reg.reject_reason = "rejected", actor.id, utcnow(), reason.strip()
    audit.record(db, actor, "registration", f"Registration {reg.number} rejected: {reg.reject_reason}")
    email.send(tasks, reg.email, f"Your registration {reg.number} – {settings.firm_name}",
               f"Hello {reg.full_name},\n\nWe could not approve your registration {reg.number}.\n\n"
               f"Reason: {reg.reject_reason}\n\nYou can register again with the corrected details.")
