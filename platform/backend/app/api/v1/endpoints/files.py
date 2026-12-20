"""File downloads. Access is checked against the owning request on every call,
and every download is written to the audit log."""

import uuid

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_actor
from app.core.db import get_db
from app.core.errors import NotFound
from app.core.storage import get_storage
from app.models import Attachment, Deliverable, DocumentFile, RequestDocument, ServiceRequest
from app.models.enums import RequestStatus
from app.services import activity
from app.services.access import can_view
from app.services.actor import Actor

router = APIRouter(prefix="/files", tags=["files"])


def _stream(key: str, filename: str, content_type: str, inline: bool):
    fh = get_storage().open(key)
    disposition = "inline" if inline else "attachment"
    safe = filename.replace('"', "")
    return StreamingResponse(fh, media_type=content_type,
                             headers={"Content-Disposition": f'{disposition}; filename="{safe}"',
                                      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


async def _check(db, actor: Actor, request_id: uuid.UUID) -> ServiceRequest:
    req = await db.get(ServiceRequest, request_id)
    if req is None or not can_view(actor, req):
        raise NotFound("File not found.")
    return req


@router.get("/document/{file_id}")
async def document_file(file_id: uuid.UUID, inline: bool = True, actor: Actor = Depends(get_actor),
                        db: AsyncSession = Depends(get_db)):
    f = await db.get(DocumentFile, file_id)
    if f is None:
        raise NotFound("File not found.")
    doc = await db.get(RequestDocument, f.document_id)
    req = await _check(db, actor, doc.request_id)
    await activity.record(db, actor, "file.viewed", f"Viewed {f.filename}", request=req, entity="document_file",
                          entity_id=f.id)
    return _stream(f.storage_key, f.filename, f.content_type, inline)


@router.get("/attachment/{attachment_id}")
async def attachment(attachment_id: uuid.UUID, inline: bool = True, actor: Actor = Depends(get_actor),
                     db: AsyncSession = Depends(get_db)):
    a = await db.get(Attachment, attachment_id)
    if a is None:
        raise NotFound("File not found.")
    req = await _check(db, actor, a.request_id)
    if actor.is_customer and a.owner_type == "deliverable" and req.status not in {RequestStatus.DELIVERED, RequestStatus.CLOSED}:
        raise NotFound("File not found.")
    await activity.record(db, actor, "file.viewed", f"Viewed {a.filename}", request=req, entity="attachment",
                          entity_id=a.id)
    return _stream(a.storage_key, a.filename, a.content_type, inline)
