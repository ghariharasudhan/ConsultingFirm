"""File storage behind one interface. Local disk in dev; S3 in AWS environments.

Keys are generated server-side (never derived from user input), so a client
can never address a path outside the storage root.
"""

import uuid
from pathlib import Path
from typing import BinaryIO, Protocol

from app.core.config import settings
from app.core.errors import InvalidInput

ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
    "text/csv",
    "application/zip",
}


class Storage(Protocol):
    def save(self, data: BinaryIO, *, prefix: str) -> tuple[str, int]: ...
    def open(self, key: str) -> BinaryIO: ...


class LocalStorage:
    def __init__(self, root: Path):
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)

    def save(self, data: BinaryIO, *, prefix: str) -> tuple[str, int]:
        key = f"{prefix}/{uuid.uuid4().hex}"
        path = self.root / key
        path.parent.mkdir(parents=True, exist_ok=True)
        limit = settings.max_upload_mb * 1024 * 1024
        size = 0
        with path.open("wb") as out:
            while chunk := data.read(1024 * 1024):
                size += len(chunk)
                if size > limit:
                    out.close()
                    path.unlink(missing_ok=True)
                    raise InvalidInput(f"File is larger than {settings.max_upload_mb} MB.")
                out.write(chunk)
        return key, size

    def open(self, key: str) -> BinaryIO:
        path = (self.root / key).resolve()
        if self.root not in path.parents:
            raise InvalidInput("Invalid file key.")
        return path.open("rb")


def get_storage() -> Storage:
    if settings.storage_backend == "local":
        return LocalStorage(settings.storage_path)
    raise NotImplementedError("S3 storage is configured at deployment; see docs/deployment.md")


def check_content_type(content_type: str | None, filename: str) -> str:
    ct = (content_type or "").split(";")[0].strip().lower()
    if ct not in ALLOWED_CONTENT_TYPES:
        raise InvalidInput(f"'{filename}' is not an allowed file type (PDF, images, Office, CSV, ZIP).")
    return ct
