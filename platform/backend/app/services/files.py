import uuid

from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.core.storage import check_content_type, get_storage
from app.models import StoredFile


async def save_upload(db: AsyncSession, upload: UploadFile, *, uploaded_by: uuid.UUID | None,
                      request_id: uuid.UUID | None = None, registration_id: uuid.UUID | None = None,
                      customer_visible: bool = False) -> StoredFile:
    filename = (upload.filename or "file").replace("\\", "/").split("/")[-1][:255] or "file"
    content_type = check_content_type(upload.content_type, filename)
    prefix = f"requests/{request_id}" if request_id else f"registrations/{registration_id}"
    key, size = get_storage().save(upload.file, prefix=prefix)
    f = StoredFile(filename=filename, content_type=content_type, size=size, storage_key=key, request_id=request_id,
                   registration_id=registration_id, customer_visible=customer_visible, uploaded_by_id=uploaded_by,
                   uploaded_at=utcnow())
    db.add(f)
    await db.flush()
    return f
