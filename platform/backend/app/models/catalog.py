"""Service catalog. A Service has immutable published ServiceVersions; a
ServiceRequest points at exactly one version and copies its checklist and
steps at creation, so later catalog edits never change in-flight work."""

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime
from app.models.base import FirmMixin, IdMixin, TimestampMixin


class ServiceCategory(IdMixin, TimestampMixin, FirmMixin, Base):
    __tablename__ = "service_categories"
    __table_args__ = (UniqueConstraint("firm_id", "code"),)

    code: Mapped[str] = mapped_column(String(40))
    name: Mapped[str] = mapped_column(String(120))
    icon: Mapped[str | None] = mapped_column(String(40))
    sort: Mapped[int] = mapped_column(Integer, default=0)


class Service(IdMixin, TimestampMixin, FirmMixin, Base):
    __tablename__ = "services"
    __table_args__ = (UniqueConstraint("firm_id", "slug"), UniqueConstraint("firm_id", "code"))

    category_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_categories.id"))
    team_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("teams.id"))
    code: Mapped[str] = mapped_column(String(40))
    slug: Mapped[str] = mapped_column(String(120))
    name: Mapped[str] = mapped_column(String(200))
    icon: Mapped[str | None] = mapped_column(String(40))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    current_version_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("service_versions.id", use_alter=True, name="fk_services_current_version")
    )


class ServiceVersion(IdMixin, TimestampMixin, Base):
    __tablename__ = "service_versions"
    __table_args__ = (UniqueConstraint("service_id", "version"),)

    service_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("services.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="published")  # draft | published
    published_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    summary: Mapped[str] = mapped_column(String(400))
    description: Mapped[str] = mapped_column(Text)
    eligibility: Mapped[str | None] = mapped_column(Text)
    timeline_text: Mapped[str | None] = mapped_column(String(200))
    turnaround_days: Mapped[int] = mapped_column(Integer, default=7)  # SLA target, calendar days
    fee_text: Mapped[str | None] = mapped_column(String(200))
    base_fee: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))  # null => priced by estimate
    tax_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("18.00"))

    # Configurable gates
    requires_estimate: Mapped[bool] = mapped_column(Boolean, default=False)
    requires_review: Mapped[bool] = mapped_column(Boolean, default=False)
    payment_stage: Mapped[str] = mapped_column(String(20), default="advance")  # PaymentStage
    delivery_requires_payment: Mapped[bool] = mapped_column(Boolean, default=True)
    sla_pauses_on_query: Mapped[bool] = mapped_column(Boolean, default=True)
    needs_financial_year: Mapped[bool] = mapped_column(Boolean, default=False)


class ServiceChecklistItem(IdMixin, Base):
    __tablename__ = "service_checklist_items"

    version_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_versions.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(String(500))
    mandatory: Mapped[bool] = mapped_column(Boolean, default=True)
    cardinality: Mapped[str] = mapped_column(String(20), default="single")
    sort: Mapped[int] = mapped_column(Integer, default=0)


class ServiceStepItem(IdMixin, Base):
    __tablename__ = "service_step_items"

    version_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("service_versions.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    sla_days: Mapped[int] = mapped_column(Integer, default=1)
    sort: Mapped[int] = mapped_column(Integer, default=0)
