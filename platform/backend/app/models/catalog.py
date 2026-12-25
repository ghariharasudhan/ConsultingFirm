"""Service catalog. When a request is created it copies the service's documents and
workflow steps, so later catalog edits never change work already in progress."""

import uuid
from decimal import Decimal

from sqlalchemy import JSON, Boolean, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.models.base import IdMixin, TimestampMixin


class ServiceCategory(IdMixin, TimestampMixin, Base):
    __tablename__ = "service_categories"

    name: Mapped[str] = mapped_column(String(120), unique=True)
    sort: Mapped[int] = mapped_column(Integer, default=0)
    # The team that does this category. Service.team_id decides where requests go; a service may differ from its category.
    team_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("teams.id", name="fk_service_categories_team_id"), index=True)


class DocumentType(IdMixin, TimestampMixin, Base):
    """Master list of document types (PAN card, Aadhaar card, ...). Every uploaded customer document
    carries one, so it can later be validated against what that type should contain."""

    __tablename__ = "document_types"

    code: Mapped[str] = mapped_column(String(60), unique=True)  # fixed once created, e.g. PAN_CARD
    name: Mapped[str] = mapped_column(String(120), unique=True)
    description: Mapped[str | None] = mapped_column(String(500))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    sort: Mapped[int] = mapped_column(Integer, default=0)


class Service(IdMixin, TimestampMixin, Base):
    __tablename__ = "services"

    category_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_categories.id"), index=True)
    team_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("teams.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    slug: Mapped[str] = mapped_column(String(120), unique=True)
    summary: Mapped[str] = mapped_column(String(400))
    description: Mapped[str | None] = mapped_column(Text)
    # Timeline shown to customers, in days. Empty for ongoing work or fixed due dates; the condition then explains it.
    timeline_min_days: Mapped[int | None] = mapped_column(Integer)
    timeline_max_days: Mapped[int | None] = mapped_column(Integer)
    timeline_working_days: Mapped[bool] = mapped_column(Boolean, default=False)  # else calendar days
    timeline_condition: Mapped[str | None] = mapped_column(String(300))  # what a tentative timeline is subject to
    turnaround_days: Mapped[int] = mapped_column(Integer, default=7)  # SLA target in calendar days
    deployed: Mapped[bool] = mapped_column(Boolean, default=False, index=True)  # customers see only deployed services
    sort: Mapped[int] = mapped_column(Integer, default=0)

    # Which optional statuses this service goes through.
    uses_estimate: Mapped[bool] = mapped_column(Boolean, default=True)
    uses_advance: Mapped[bool] = mapped_column(Boolean, default=False)
    uses_review: Mapped[bool] = mapped_column(Boolean, default=False)
    uses_pre_delivery: Mapped[bool] = mapped_column(Boolean, default=False)
    uses_final: Mapped[bool] = mapped_column(Boolean, default=False)


class ServiceField(IdMixin, Base):
    """A question the customer answers when requesting the service."""

    __tablename__ = "service_fields"

    service_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("services.id", ondelete="CASCADE"), index=True)
    label: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(10), default="text")  # text | choice
    options: Mapped[list] = mapped_column(JSON, default=list)
    required: Mapped[bool] = mapped_column(Boolean, default=False)
    sort: Mapped[int] = mapped_column(Integer, default=0)


class ServiceDocument(IdMixin, Base):
    """A document the customer is asked for. The document types it accepts are in ServiceDocumentType."""

    __tablename__ = "service_documents"
    __table_args__ = (UniqueConstraint("service_id", "name", name="uq_service_documents_service_name"),)

    service_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("services.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))  # short heading, e.g. "Address proof"
    explanation: Mapped[str | None] = mapped_column(Text)  # whose document, how recent, conditions
    required: Mapped[bool] = mapped_column(Boolean, default=True)
    sort: Mapped[int] = mapped_column(Integer, default=0)


class ServiceDocumentType(IdMixin, Base):
    """A document type accepted for a service document: address proof takes an Aadhaar card, a utility bill, ..."""

    __tablename__ = "service_document_types"
    __table_args__ = (UniqueConstraint("service_document_id", "document_type_id", name="uq_service_document_types"),)

    service_document_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_documents.id", ondelete="CASCADE"), index=True)
    document_type_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("document_types.id"), index=True)
    sort: Mapped[int] = mapped_column(Integer, default=0)


class ServiceFee(IdMixin, Base):
    """One fee line. The amount is empty when it depends on something (see note) or is not set yet."""

    __tablename__ = "service_fees"

    service_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("services.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))  # professional | government | late_fee | requirement (capital, deposit)
    label: Mapped[str] = mapped_column(String(200))
    amount_min: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))  # INR
    amount_max: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))  # only for a range
    unit: Mapped[str | None] = mapped_column(String(60))  # "per class", "per year", "starting from"
    note: Mapped[str | None] = mapped_column(String(300))
    sort: Mapped[int] = mapped_column(Integer, default=0)


class ServiceNote(IdMixin, Base):
    """A line of information about the service."""

    __tablename__ = "service_notes"

    service_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("services.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))  # eligibility | deadline (statutory time limit) | detail
    text: Mapped[str] = mapped_column(Text)
    sort: Mapped[int] = mapped_column(Integer, default=0)


class ServiceStep(IdMixin, Base):
    """A predefined workflow step. Each becomes a work item on the request, with its checklist."""

    __tablename__ = "service_steps"

    service_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("services.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(400))
    checklist: Mapped[list] = mapped_column(JSON, default=list)  # list of labels
    sort: Mapped[int] = mapped_column(Integer, default=0)
