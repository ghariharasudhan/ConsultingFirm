import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_actor
from app.core.db import get_db, utcnow
from app.models import Notification
from app.services.actor import Actor
from app.services.views import iso

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("")
async def list_notifications(actor: Actor = Depends(get_actor), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(Notification).where(Notification.user_id == actor.id)
                             .order_by(Notification.created_at.desc()).limit(50))).scalars()
    unread = (await db.execute(select(func.count()).select_from(Notification).where(
        Notification.user_id == actor.id, Notification.read_at.is_(None)))).scalar_one()
    return {"unread": unread,
            "items": [{"id": str(n.id), "title": n.title, "body": n.body, "link": n.link,
                       "read": n.read_at is not None, "at": iso(n.created_at)} for n in rows]}


@router.post("/{notification_id}/read")
async def mark_read(notification_id: uuid.UUID, actor: Actor = Depends(get_actor), db: AsyncSession = Depends(get_db)):
    await db.execute(update(Notification).where(Notification.id == notification_id, Notification.user_id == actor.id,
                                                Notification.read_at.is_(None)).values(read_at=utcnow()))
    return {"ok": True}


@router.post("/read-all")
async def mark_all_read(actor: Actor = Depends(get_actor), db: AsyncSession = Depends(get_db)):
    await db.execute(update(Notification).where(Notification.user_id == actor.id, Notification.read_at.is_(None))
                     .values(read_at=utcnow()))
    return {"ok": True}
