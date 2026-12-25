"""Document types: which ones a service document accepts, and checking what was chosen at upload."""

import uuid
from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import InvalidInput
from app.models import (
    DocumentType, RequestDocument, RequestDocumentType, Service, ServiceDocument, ServiceDocumentType,
)

OTHER_NAME = "Other"  # the extra slot every request has, for files the service did not ask for
OTHER_CODE = "OTHER"


def type_out(t: DocumentType) -> dict:
    return {"code": t.code, "name": t.name}


async def for_service_documents(db: AsyncSession, service_id: uuid.UUID) -> dict[uuid.UUID, list[DocumentType]]:
    """Service document id -> accepted types, in order."""
    out = defaultdict(list)
    for doc_id, t in (await db.execute(
        select(ServiceDocumentType.service_document_id, DocumentType)
        .join(DocumentType, DocumentType.id == ServiceDocumentType.document_type_id)
        .join(ServiceDocument, ServiceDocument.id == ServiceDocumentType.service_document_id)
        .where(ServiceDocument.service_id == service_id).order_by(ServiceDocumentType.sort)
    )).all():
        out[doc_id].append(t)
    return out


async def for_request_documents(db: AsyncSession, document_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[DocumentType]]:
    out = defaultdict(list)
    if document_ids:
        for doc_id, t in (await db.execute(
            select(RequestDocumentType.document_id, DocumentType)
            .join(DocumentType, DocumentType.id == RequestDocumentType.document_type_id)
            .where(RequestDocumentType.document_id.in_(document_ids)).order_by(RequestDocumentType.sort)
        )).all():
            out[doc_id].append(t)
    return out


async def other_type(db: AsyncSession) -> DocumentType:
    t = (await db.execute(select(DocumentType).where(DocumentType.code == OTHER_CODE))).scalar_one_or_none()
    if t is None:
        t = DocumentType(code=OTHER_CODE, name="Other document", sort=9990)
        db.add(t)
        await db.flush()
    return t


def pick(name: str, accepted: list[DocumentType], code: str) -> DocumentType:
    for t in accepted:
        if t.code == code:
            return t
    raise InvalidInput(f"Choose the document type for “{name}”.")


async def check_uploads(db: AsyncSession, service: Service, names: list[str], codes: list[str]) -> list[DocumentType]:
    """Each uploaded file names the service document it answers and its type; returns the types, in file order."""
    if len(names) != len(codes):
        raise InvalidInput("Each file must say its document type.")
    if not names:
        return []
    docs = {d.name: d.id for d in (await db.execute(select(ServiceDocument).where(ServiceDocument.service_id == service.id))).scalars()}
    types = await for_service_documents(db, service.id)
    out = []
    for name, code in zip(names, codes, strict=True):
        if name in docs:
            out.append(pick(name, types[docs[name]], code))
        elif name == OTHER_NAME:
            out.append(pick(name, [await other_type(db)], code))
        else:
            raise InvalidInput("A file was attached to an unknown document.")
    return out


async def add_other_document(db: AsyncSession, request_id: uuid.UUID, name: str, t: DocumentType) -> RequestDocument:
    """A document the service does not (or no longer) ask for."""
    doc = RequestDocument(request_id=request_id, name=name, required=False, sort=999)
    db.add(doc)
    await db.flush()
    db.add(RequestDocumentType(document_id=doc.id, document_type_id=t.id))
    return doc
