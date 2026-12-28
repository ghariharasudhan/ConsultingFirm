import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.models import AuditEvent
from app.services.actor import Actor


def record(db: AsyncSession, actor: Actor | None, action: str, summary: str, *, request_id: uuid.UUID | None = None,
           customer_visible: bool = False, data: dict | None = None) -> None:
    """Add an audit event to the current transaction. customer_visible events form the portal timeline."""
    db.add(AuditEvent(request_id=request_id, actor_id=actor.id if actor else None,
                      actor_label=actor.audit_label[:200] if actor else "system", action=action, summary=summary[:500],
                      data=data, customer_visible=customer_visible, created_at=utcnow()))
