"""The service request and everything that hangs off it."""

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import JSON, Boolean, Date, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime
from app.models.base import IdMixin, TimestampMixin


class ServiceRequest(IdMixin, TimestampMixin, Base):
    __tablename__ = "service_requests"

    number: Mapped[str] = mapped_column(String(30), unique=True)
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("customers.id"), index=True)
    service_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("services.id"), index=True)
    team_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("teams.id"), index=True)  # the service's team
    status_code: Mapped[str] = mapped_column(ForeignKey("statuses.code"), index=True)
    created_by_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    # How it reached us when staff created it for the customer (app/services/customers.py SOURCES); empty when the customer did.
    source: Mapped[str | None] = mapped_column(String(20))
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), index=True)

    # Copied from the service when the request was created.
    service_name: Mapped[str] = mapped_column(String(200))
    uses_estimate: Mapped[bool] = mapped_column(Boolean)
    uses_advance: Mapped[bool] = mapped_column(Boolean)
    uses_review: Mapped[bool] = mapped_column(Boolean)
    uses_pre_delivery: Mapped[bool] = mapped_column(Boolean)
    uses_final: Mapped[bool] = mapped_column(Boolean)
    turnaround_days: Mapped[int] = mapped_column(Integer)

    answers: Mapped[list] = mapped_column(JSON, default=list)  # [{"label", "value"}]
    urgency: Mapped[str | None] = mapped_column(String(40))
    note: Mapped[str | None] = mapped_column(Text)

    submitted_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    sla_paused_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    sla_paused_seconds: Mapped[int] = mapped_column(Integer, default=0)
    delivered_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    delivery_message: Mapped[str | None] = mapped_column(Text)
    closed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class StatusChange(IdMixin, Base):
    """Every status move, so the time spent in each status can be measured."""

    __tablename__ = "status_changes"

    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    from_code: Mapped[str | None] = mapped_column(String(40))
    to_code: Mapped[str] = mapped_column(String(40))
    note: Mapped[str | None] = mapped_column(String(500))
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    at: Mapped[datetime] = mapped_column(UTCDateTime)


class StoredFile(IdMixin, Base):
    """An uploaded file. Never overwritten. customer_visible decides whether the customer may download it."""

    __tablename__ = "files"

    filename: Mapped[str] = mapped_column(String(255))
    content_type: Mapped[str] = mapped_column(String(120))
    size: Mapped[int] = mapped_column(Integer)
    storage_key: Mapped[str] = mapped_column(String(300))
    request_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    registration_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("registrations.id", ondelete="CASCADE"), index=True)
    customer_visible: Mapped[bool] = mapped_column(Boolean, default=False)
    uploaded_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    uploaded_at: Mapped[datetime] = mapped_column(UTCDateTime)


class RequestDocument(IdMixin, Base):
    """A document the customer gives us. The agent checks each one."""

    __tablename__ = "request_documents"

    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    explanation: Mapped[str | None] = mapped_column(Text)
    required: Mapped[bool] = mapped_column(Boolean, default=True)
    sort: Mapped[int] = mapped_column(Integer, default=0)
    review_state: Mapped[str] = mapped_column(String(20), default="pending")  # pending | reviewed | issue
    reviewed_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    reviewed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class RequestDocumentType(IdMixin, Base):
    """A document type accepted for this document, copied from the service."""

    __tablename__ = "request_document_types"

    document_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("request_documents.id", ondelete="CASCADE"), index=True)
    document_type_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("document_types.id"))
    sort: Mapped[int] = mapped_column(Integer, default=0)


class RequestDocumentFile(IdMixin, Base):
    __tablename__ = "request_document_files"

    document_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("request_documents.id", ondelete="CASCADE"), index=True)
    document_type_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("document_types.id"))  # chosen at upload
    file_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("files.id", ondelete="CASCADE"))


class WorkItem(IdMixin, Base):
    """One of the service's workflow steps, worked on this request."""

    __tablename__ = "work_items"

    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(400))
    sort: Mapped[int] = mapped_column(Integer, default=0)
    checklist: Mapped[list] = mapped_column(JSON, default=list)  # [{"label", "done"}]
    state: Mapped[str] = mapped_column(String(20), default="open")  # open | complete | review | changes | approved
    remarks: Mapped[str | None] = mapped_column(Text)
    completed_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    completed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class WorkItemFile(IdMixin, Base):
    __tablename__ = "work_item_files"

    work_item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("work_items.id", ondelete="CASCADE"), index=True)
    file_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("files.id", ondelete="CASCADE"))
    doc_type: Mapped[str] = mapped_column(String(40))
    delivered: Mapped[bool] = mapped_column(Boolean, default=False)  # chosen for the customer at delivery


class Ticket(IdMixin, Base):
    """A clarification. External tickets are with the customer; internal ones stay with staff."""

    __tablename__ = "tickets"

    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    number: Mapped[str] = mapped_column(String(10))
    subject: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(10))  # external | internal
    state: Mapped[str] = mapped_column(String(20))  # pending_agent | pending_customer | pending_reviewer | closed
    document_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("request_documents.id", ondelete="SET NULL"))
    work_item_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("work_items.id", ondelete="SET NULL"))
    waiting_for_customer: Mapped[bool] = mapped_column(Boolean, default=False)
    raised_by_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime)
    closed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class TicketMessage(IdMixin, Base):
    __tablename__ = "ticket_messages"

    ticket_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("tickets.id", ondelete="CASCADE"), index=True)
    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    body: Mapped[str] = mapped_column(Text)
    file_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("files.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime)


class Payment(IdMixin, Base):
    """A payment asked for in one of the payment statuses. Finance requests it, the customer
    records how they paid, and Finance confirms it."""

    __tablename__ = "payments"

    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_requests.id", ondelete="CASCADE"), index=True)
    stage: Mapped[str] = mapped_column(String(20))  # estimate | advance | pre_delivery | final
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    note: Mapped[str | None] = mapped_column(String(500))
    state: Mapped[str] = mapped_column(String(20), default="requested")  # requested | reported | confirmed
    requested_by_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    requested_at: Mapped[datetime] = mapped_column(UTCDateTime)
    mode: Mapped[str | None] = mapped_column(String(30))  # bank_transfer | cheque | upi
    reference: Mapped[str | None] = mapped_column(String(100))
    paid_on: Mapped[date | None] = mapped_column(Date)
    proof_file_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("files.id", ondelete="SET NULL"))
    reported_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    reported_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    confirmed_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    confirmed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    returned_note: Mapped[str | None] = mapped_column(String(500))  # set when Finance could not find the payment
