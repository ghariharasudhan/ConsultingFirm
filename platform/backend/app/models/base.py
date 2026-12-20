import uuid
from datetime import datetime

from sqlalchemy import ForeignKey, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import UTCDateTime, utcnow


class IdMixin:
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow, nullable=False)


class FirmMixin:
    """Every business table carries firm_id so the platform can serve more than
    one firm later without a data migration. One firm today."""

    firm_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("firms.id"), index=True, nullable=False)
