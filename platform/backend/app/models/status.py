"""The status master: one status list shared by every service."""

from sqlalchemy import Boolean, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.models.base import TimestampMixin


class Status(TimestampMixin, Base):
    """System statuses drive the workflow; their code, queue and rules are fixed (app/services/statuses.py).
    Agent statuses are added by admins and picked by the agent by hand while work is in progress."""

    __tablename__ = "statuses"

    code: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    kind: Mapped[str] = mapped_column(String(10))  # system | agent
    sort: Mapped[int] = mapped_column(Integer, default=0)
    # Agent statuses only: who the request waits for (customer | third_party | agent).
    pending_with: Mapped[str | None] = mapped_column(String(20))
    pauses_sla: Mapped[bool] = mapped_column(Boolean, default=False)
    customer_label: Mapped[str] = mapped_column(String(120))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
