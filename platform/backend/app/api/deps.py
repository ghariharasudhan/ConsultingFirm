from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import SESSION_COOKIE_NAME, decode_session_token
from app.models import User
from app.models.enums import StaffRole
from app.services.actor import Actor, load_actor


async def get_actor(request: Request, db: AsyncSession = Depends(get_db)) -> Actor:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    user_id = decode_session_token(token) if token else None
    if user_id is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated.")
    user = await db.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated.")
    return await load_actor(db, user)


async def customer(actor: Actor = Depends(get_actor)) -> Actor:
    if not actor.is_customer:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Customer portal only.")
    return actor


async def staff(actor: Actor = Depends(get_actor)) -> Actor:
    if not actor.is_staff:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Staff workspace only.")
    return actor


def staff_with(*roles: StaffRole):
    async def dep(actor: Actor = Depends(staff)) -> Actor:
        if not actor.has(*roles, StaffRole.ADMIN):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You do not have access to this area.")
        return actor

    return dep
