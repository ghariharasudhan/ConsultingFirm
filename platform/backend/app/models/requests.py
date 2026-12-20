"""The Service Request (a.k.a. engagement) and everything hanging off it."""

import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, ForeignKey, Integer, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime
from app.models.base import FirmMixin, IdMixin, TimestampMixin


class ServiceRequest(IdMixin, TimestampMixin, FirmMixin, Base):
    __tablename__ = "service_requests"
    __table_args__ = (UniqueConstraint("firm_id", "number"),)

    number: Mapped[str] = mapped_column(String(30))
    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organisations.id"), index=True)
    created_by_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    service_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("services.id"), index=True)
    service_version_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_versions.id"))
    team_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("teams.id"), index=True)
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), index=True)
    prepared_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    reviewer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))

    priority: Mapped[str] = mapped_column(String(10), default="normal")
    financial_year: Mapped[str | None] = mapped_column(String(9))
    period: Mapped[str | None] = mapped_column(String(40))
    description: Mapped[str | None] = mapped_column(Text)

    # Independent status dimensions (see app/models/enums.py)
    status: Mapped[str] = mapped_column(String(20), default="draft", index=True)
    review_status: Mapped[str] = mapped_column(String(20), default="not_required")
    commercial_status: Mapped[str] = mapped_column(String(30), default="not_required")
    payment_status: Mapped[str] = mapped_column(String(20), default="not_required")
    current_step_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("request_steps.id", use_alter=True, name="fk_requests_current_step")
    )

    # SLA
    submitted_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    due_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    sla_paused_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    delivered_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    closed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    # Optimistic concurrency: clients send the version they saw; stale writes are rejected.
    row_version: Mapped[int] = mapped_column(Integer, default=1)


class RequestStep(IdMixin, Base):
    __tablename__ = "request_steps"

    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    sort: Mapped[int] = mapped_column(Integer)
    sla_days: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(20), default="todo")
    started_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    completed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    completed_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    comment: Mapped[str | None] = mapped_column(Text)


class RequestDocument(IdMixin, TimestampMixin, Base):
    """One checklist slot. Files uploaded against it are versioned in DocumentFile."""

    __tablename__ = "request_documents"

    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(String(500))
    mandatory: Mapped[bool] = mapped_column(Boolean, default=True)
    cardinality: Mapped[str] = mapped_column(String(20), default="single")
    source: Mapped[str] = mapped_column(String(20), default="checklist")  # checklist | requested
    sort: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    review_note: Mapped[str | None] = mapped_column(String(1000))
    reviewed_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    reviewed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    requested_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))


class DocumentFile(IdMixin, Base):
    """Uploaded file. Never overwritten: a replacement is a new row with version+1."""

    __tablename__ = "document_files"

    document_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("request_documents.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    filename: Mapped[str] = mapped_column(String(255))
    content_type: Mapped[str] = mapped_column(String(120))
    size: Mapped[int] = mapped_column(Integer)
    storage_key: Mapped[str] = mapped_column(String(300))
    uploaded_by_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    uploaded_at: Mapped[datetime] = mapped_column(UTCDateTime)
    is_current: Mapped[bool] = mapped_column(Boolean, default=True)


class Query(IdMixin, TimestampMixin, Base):
    """A customer-visible clarification. Kept in a different table from
    InternalNote so internal discussion can never leak via a visibility flag."""

    __tablename__ = "queries"
    __table_args__ = (UniqueConstraint("request_id", "number"),)

    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    number: Mapped[str] = mapped_column(String(10))
    subject: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(20), default="open")
    raised_by_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    due_date: Mapped[date | None] = mapped_column(Date)
    closed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class QueryMessage(IdMixin, Base):
    __tablename__ = "query_messages"

    query_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("queries.id", ondelete="CASCADE"), index=True)
    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime)


class Attachment(IdMixin, Base):
    """File attached to a query message, a deliverable, or a payment proof."""

    __tablename__ = "attachments"

    owner_type: Mapped[str] = mapped_column(String(30))  # query_message | deliverable | payment
    owner_id: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    filename: Mapped[str] = mapped_column(String(255))
    content_type: Mapped[str] = mapped_column(String(120))
    size: Mapped[int] = mapped_column(Integer)
    storage_key: Mapped[str] = mapped_column(String(300))
    uploaded_by_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    uploaded_at: Mapped[datetime] = mapped_column(UTCDateTime)


class InternalNote(IdMixin, Base):
    __tablename__ = "internal_notes"

    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime)


class ReviewEvent(IdMixin, Base):
    __tablename__ = "review_events"

    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    actor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(String(20))  # submitted | returned | approved
    comment: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime)


class Deliverable(IdMixin, Base):
    __tablename__ = "deliverables"

    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    attachment_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("attachments.id"))
    created_by_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime)
