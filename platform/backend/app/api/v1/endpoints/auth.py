"""Sign-in for customers and staff alike: email (the user ID) and password.
The session is a signed, HTTP-only cookie."""

import logging

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_actor
from app.core.config import settings
from app.core.db import get_db, utcnow
from app.core.security import SESSION_COOKIE_NAME, create_session_token, verify_password
from app.core.throttle import throttle
from app.models import Customer, CustomerUser, Team, User
from app.services import accounts
from app.services.actor import Actor

router = APIRouter(prefix="/auth", tags=["auth"])
log = logging.getLogger("app.auth")


class Login(BaseModel):
    email: EmailStr
    password: str = Field(max_length=200)
    remember: bool = False


class Forgot(BaseModel):
    email: EmailStr


class SetPassword(BaseModel):
    token: str = Field(max_length=200)
    password: str = Field(max_length=200)


def _set_cookie(response: Response, user: User, remember: bool = True) -> None:
    response.set_cookie(SESSION_COOKIE_NAME, create_session_token(user.id), httponly=True, samesite="lax",
                        secure=settings.session_cookie_secure,
                        max_age=settings.session_ttl_minutes * 60 if remember else None, path="/")


def _ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


@router.get("/config")
async def auth_config():
    return {"firm_name": settings.firm_name, "dev_links": settings.is_dev and settings.email_is_logged}


@router.post("/login")
async def login(body: Login, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    throttle(f"login:{_ip(request)}:{body.email.lower()}", limit=8, window_s=600)
    user = await accounts.user_by_email(db, body.email)
    if user is None or not user.is_active or not verify_password(body.password, user.password_hash):
        log.info("Failed sign-in for %s", body.email)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email or password is incorrect.")
    user.last_login_at = utcnow()
    _set_cookie(response, user, body.remember)
    return {"kind": user.kind}


@router.post("/forgot-password")
async def forgot_password(body: Forgot, request: Request, tasks: BackgroundTasks, db: AsyncSession = Depends(get_db)):
    """Always answers the same way, so it does not reveal which emails have accounts."""
    throttle(f"forgot:{_ip(request)}", limit=5, window_s=900)
    user = await accounts.user_by_email(db, body.email)
    out = {"ok": True}
    if user and user.is_active:
        link = await accounts.password_link(db, user, "reset")
        accounts.send_set_password(tasks, user, link, "We received a request to reset your password.")
        if settings.is_dev and settings.email_is_logged:
            out["dev_link"] = link
    return out


@router.get("/password-link")
async def password_link_info(token: str, db: AsyncSession = Depends(get_db)):
    t, user = await accounts.token_user(db, token)
    data = {"email": user.email, "full_name": user.full_name, "purpose": t.purpose, "kind": user.kind}
    if user.kind == "customer":
        c = (await db.execute(select(Customer).join(CustomerUser, CustomerUser.customer_id == Customer.id)
                              .where(CustomerUser.user_id == user.id))).scalars().first()
        data["customer_number"] = c.number if c else None
    return data


@router.post("/set-password")
async def set_password(body: SetPassword, response: Response, db: AsyncSession = Depends(get_db)):
    user = await accounts.set_password(db, body.token, body.password)
    user.last_login_at = utcnow()
    _set_cookie(response, user)
    return {"kind": user.kind}


@router.post("/logout")
async def logout(response: Response):
    response.delete_cookie(SESSION_COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/me")
async def me(actor: Actor = Depends(get_actor), db: AsyncSession = Depends(get_db)):
    u = actor.user
    data = {"id": u.id, "email": u.email, "full_name": u.full_name, "kind": u.kind, "firm_name": settings.firm_name}
    if actor.is_staff:
        teams = (await db.execute(select(Team).where(Team.id.in_(actor.team_ids)).order_by(Team.name))).scalars().all() \
            if actor.team_ids else []
        data["permissions"] = sorted(actor.permissions)
        data["teams"] = [{"id": t.id, "name": t.name, "is_lead": t.id in actor.lead_team_ids} for t in teams]
    else:
        c = (await db.execute(select(Customer).where(Customer.id.in_(actor.customer_ids)))).scalars().first() \
            if actor.customer_ids else None
        data["customer"] = {"id": c.id, "number": c.number, "name": c.name} if c else None
    return data
