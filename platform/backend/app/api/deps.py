from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import SESSION_COOKIE_NAME, decode_session_token
from app.models import User
from app.services import permissions as P
from app.services.actor import Actor, load_actor

WORK_AS_PERMISSION = P.MANAGE_USERS


async def get_signed_in(request: Request, db: AsyncSession = Depends(get_db)) -> Actor:
    """The person who signed in, whoever they work as. Only get_actor and the Work as endpoints need this."""
    token = request.cookies.get(SESSION_COOKIE_NAME)
    claims = decode_session_token(token) if token else None
    if claims is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not signed in.")
    user = await db.get(User, claims.user_id)
    if user is None or not user.is_active or not user.password_hash:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not signed in.")
    request.state.session = claims
    return await load_actor(db, user)


async def get_actor(request: Request, signed_in: Actor = Depends(get_signed_in), db: AsyncSession = Depends(get_db)) -> Actor:
    """Who the request runs as: the signed-in person, or the staff member they "Work as" (that person's permissions
    and teams, so every screen behaves as it does for them). Checked on every request: when the signed-in person loses
    the permission, or the other is deactivated, the request runs as the signed-in person again."""
    acting_as = request.state.session.acting_as
    if acting_as is None or acting_as == signed_in.id or not signed_in.can(WORK_AS_PERMISSION):
        return signed_in
    target = await db.get(User, acting_as)
    if target is None or not target.is_active or target.kind != "staff":
        return signed_in
    actor = await load_actor(db, target)
    actor.signed_in = signed_in.user
    return actor


async def customer(actor: Actor = Depends(get_actor)) -> Actor:
    if not actor.is_customer or not actor.customer_ids:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Customer portal only.")
    return actor


async def staff(actor: Actor = Depends(get_actor)) -> Actor:
    if not actor.is_staff:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Staff workspace only.")
    return actor


def staff_with(permission: str):
    async def dep(actor: Actor = Depends(staff)) -> Actor:
        if not actor.can(permission):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You do not have access to this area.")
        return actor

    return dep
