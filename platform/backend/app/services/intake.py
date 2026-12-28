"""A new request for a customer we already have: sent by the customer in the portal, or created by staff
from an email, a call or a message."""

import json
import uuid

from fastapi import UploadFile
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import InvalidInput
from app.models import Customer, RequestDocument, Service, ServiceField, ServiceRequest
from app.services import audit, doctypes, workflow as W
from app.services.actor import Actor
from app.services.customers import check_source
from app.services.files import save_upload


class Answer(BaseModel):
    field_id: uuid.UUID
    value: str = Field(max_length=500)


class NewRequest(BaseModel):
    service_id: uuid.UUID
    answers: list[Answer] = []
    urgency: str | None = Field(default=None, max_length=40)
    note: str | None = Field(default=None, max_length=4000)


def parse[T: BaseModel](model: type[T], data: str) -> T:
    """The JSON part of a form that also carries files."""
    try:
        return model.model_validate(json.loads(data))
    except (ValueError, ValidationError) as exc:
        raise InvalidInput("Some fields are missing or invalid.") from exc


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


async def submit(db: AsyncSession, actor: Actor, customer: Customer, body: NewRequest, files: list[UploadFile],
                 file_docs: list[str], file_types: list[str], *, source: str | None = None) -> ServiceRequest:
    """`source` says how the request reached us; staff must give it, and it stays empty when the customer sends the request."""
    how = check_source(source or "") if actor.is_staff else None
    if len(files) != len(file_docs):
        raise InvalidInput("Each file must say which document it is.")
    service = await db.get(Service, body.service_id)
    if service is None or not service.deployed:
        raise InvalidInput("Pick a service.")
    answers = await answers_for(db, service, body.answers)
    types = await doctypes.check_uploads(db, service, file_docs, file_types)
    req = await W.create_request(db, customer=customer, service=service, created_by=actor.user, answers=answers,
                                 urgency=body.urgency, note=(body.note or "").strip() or None,
                                 source=source if how else None)
    docs = {d.name: d for d in (await db.execute(select(RequestDocument).where(RequestDocument.request_id == req.id))).scalars()}
    for upload, name, t in zip(files, file_docs, types, strict=True):
        doc = docs.get(name)
        if doc is None:
            doc = docs[name] = await doctypes.add_other_document(db, req.id, name, t)
        f = await save_upload(db, upload, uploaded_by=actor.id, request_id=req.id, customer_visible=True)
        await W.attach_document_file(db, doc, f, t)
    if how:
        audit.record(db, actor, "customer_status", f"Request created for you by our team (received by: {how})", request_id=req.id,
                     customer_visible=True)
        audit.record(db, actor, "created", f"Request {req.number} created for the customer (received by: {how})", request_id=req.id)
    else:
        audit.record(db, actor, "customer_status", "Request received", request_id=req.id, customer_visible=True)
        audit.record(db, actor, "created", f"Request {req.number} submitted by the customer", request_id=req.id)
    return req
