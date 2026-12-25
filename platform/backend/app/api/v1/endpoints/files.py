"""File downloads. Access is checked against the owning request or registration on every call."""

import uuid

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_actor
from app.core.db import get_db
from app.core.errors import NotFound
from app.core.storage import get_storage
from app.models import ServiceRequest, StoredFile
from app.services import permissions as P
from app.services.actor import Actor
from app.services.workflow import staff_can_view

router = APIRouter(prefix="/files", tags=["files"])


@router.get("/{file_id}")
async def download(file_id: uuid.UUID, inline: bool = True, actor: Actor = Depends(get_actor),
                   db: AsyncSession = Depends(get_db)):
    f = await db.get(StoredFile, file_id)
    if f is None:
        raise NotFound("File not found.")
    req = await db.get(ServiceRequest, f.request_id) if f.request_id else None
    if req is not None:
        if actor.is_customer:
            allowed = req.customer_id in actor.customer_ids and f.customer_visible
        else:
            allowed = staff_can_view(actor, req)
    else:
        allowed = f.registration_id is not None and actor.can(P.APPROVE_CUSTOMERS)
    if not allowed:
        raise NotFound("File not found.")
    safe = f.filename.replace('"', "")
    return StreamingResponse(get_storage().open(f.storage_key), media_type=f.content_type, headers={
        "Content-Disposition": f'{"inline" if inline else "attachment"}; filename="{safe}"',
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})
