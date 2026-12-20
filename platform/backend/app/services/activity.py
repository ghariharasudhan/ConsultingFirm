"""Audit trail and in-app notifications. Both are written inside the caller's
transaction, so a change and its record commit (or roll back) together."""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.models import AuditEvent, Notification, OrgMember, ServiceRequest, User
from app.services.actor import Actor


async def record(
    db: AsyncSession,
    actor: Actor | None,
    action: str,
    summary: str,
    *,
    request: ServiceRequest | None = None,
    entity: str = "service_request",
    entity_id: uuid.UUID | None = None,
    data: dict | None = None,
    customer_visible: bool = False,
    firm_id: uuid.UUID | None = None,
) -> None:
    db.add(
        AuditEvent(
            firm_id=firm_id or (actor.firm_id if actor else request.firm_id),
            request_id=request.id if request else None,
            actor_id=actor.id if actor else None,
            actor_label=actor.user.full_name if actor else "system",
            action=action,
            entity=entity,
            entity_id=entity_id or (request.id if request else None),
            summary=summary,
            data=data,
            customer_visible=customer_visible,
            created_at=utcnow(),
        )
    )


async def notify(
    db: AsyncSession,
    user_ids: set[uuid.UUID] | list[uuid.UUID],
    title: str,
    *,
    body: str | None = None,
    request: ServiceRequest | None = None,
    link: str | None = None,
    exclude: uuid.UUID | None = None,
) -> None:
    now = utcnow()
    for uid in set(user_ids):
        if uid is None or uid == exclude:
            continue
        db.add(Notification(user_id=uid, request_id=request.id if request else None, title=title, body=body,
                            link=link, created_at=now))


async def org_user_ids(db: AsyncSession, org_id: uuid.UUID) -> list[uuid.UUID]:
    rows = await db.execute(
        select(OrgMember.user_id).join(User, User.id == OrgMember.user_id)
        .where(OrgMember.org_id == org_id, User.is_active.is_(True))
    )
    return list(rows.scalars())


async def notify_customer(db: AsyncSession, req: ServiceRequest, title: str, body: str | None = None,
                          exclude: uuid.UUID | None = None) -> None:
    await notify(db, await org_user_ids(db, req.org_id), title, body=body, request=req,
                 link=f"/portal/requests/{req.id}", exclude=exclude)


async def notify_staff(db: AsyncSession, user_ids, req: ServiceRequest, title: str, body: str | None = None,
                       exclude: uuid.UUID | None = None) -> None:
    await notify(db, [u for u in user_ids if u], title, body=body, request=req,
                 link=f"/work/requests/{req.id}", exclude=exclude)
