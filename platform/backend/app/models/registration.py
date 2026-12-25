"""A new customer's registration, sent together with their first service request.
Nothing else exists until someone with the approval permission approves it."""

import uuid
from datetime import datetime

from sqlalchemy import JSON, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime
from app.models.base import IdMixin


class Registration(IdMixin, Base):
    __tablename__ = "registrations"

    number: Mapped[str] = mapped_column(String(20), unique=True)
    state: Mapped[str] = mapped_column(String(20), default="pending", index=True)  # pending | approved | rejected

    full_name: Mapped[str] = mapped_column(String(200))
    email: Mapped[str] = mapped_column(String(254), index=True)
    phone: Mapped[str] = mapped_column(String(30))
    customer_kind: Mapped[str] = mapped_column(String(20))  # business | individual | trust
    business_name: Mapped[str | None] = mapped_column(String(200))
    business_type: Mapped[str | None] = mapped_column(String(60))
    pan: Mapped[str | None] = mapped_column(String(10))
    gstin: Mapped[str | None] = mapped_column(String(15))
    city: Mapped[str | None] = mapped_column(String(100))
    state_name: Mapped[str | None] = mapped_column(String(60))

    service_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("services.id"))
    answers: Mapped[list] = mapped_column(JSON, default=list)
    urgency: Mapped[str | None] = mapped_column(String(40))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, index=True)

    decided_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    decided_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    reject_reason: Mapped[str | None] = mapped_column(String(1000))
    customer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("customers.id"))
    request_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("service_requests.id"))


class RegistrationDocument(IdMixin, Base):
    __tablename__ = "registration_documents"

    registration_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("registrations.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))  # the service document it answers
    document_type_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("document_types.id"))  # chosen at upload
    file_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("files.id", ondelete="CASCADE"))
