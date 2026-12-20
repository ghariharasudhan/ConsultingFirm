"""Authentication.

Customers: email + password (always).
Staff: Microsoft Entra ID OIDC when AUTH_TYPE=entra; email-only sign-in when
AUTH_TYPE=no_password (local dev only; refused in staging/prod by config).
Either way the result is the same signed, HTTP-only session cookie.
"""

import logging

from authlib.integrations.starlette_client import OAuth
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, EmailStr
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_actor
from app.core.config import settings
from app.core.db import get_db
from app.core.security import SESSION_COOKIE_NAME, create_session_token, verify_password
from app.models import Organisation, Team, User
from app.models.enums import UserKind
from app.services.actor import Actor

router = APIRouter(prefix="/auth", tags=["auth"])
log = logging.getLogger("app.auth")

oauth = OAuth()
if settings.auth_type == "entra":
    oauth.register(
        name="entra",
        client_id=settings.entra_client_id,
        client_secret=settings.entra_client_secret,
        server_metadata_url=f"https://login.microsoftonline.com/{settings.entra_tenant_id}/v2.0/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile"},
    )


class CustomerLogin(BaseModel):
    email: EmailStr
    password: str


class DevStaffLogin(BaseModel):
    email: EmailStr


def _set_cookie(response: Response, user: User) -> None:
    response.set_cookie(
        SESSION_COOKIE_NAME, create_session_token(user.id), httponly=True, samesite="lax",
        secure=settings.session_cookie_secure, max_age=settings.session_ttl_minutes * 60, path="/",
    )


async def _find(db: AsyncSession, email: str, kind: UserKind) -> User | None:
    return (await db.execute(
        select(User).where(func.lower(User.email) == email.lower(), User.kind == kind, User.is_active.is_(True))
    )).scalar_one_or_none()


@router.get("/config")
async def auth_config():
    return {"staff_auth": settings.auth_type, "firm_name": settings.firm_name}


@router.post("/customer/login")
async def customer_login(body: CustomerLogin, response: Response, db: AsyncSession = Depends(get_db)):
    user = await _find(db, body.email, UserKind.CUSTOMER)
    if user is None or not verify_password(body.password, user.password_hash):
        log.info("Failed customer login for %s", body.email)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email or password is incorrect.")
    _set_cookie(response, user)
    return {"ok": True}


@router.post("/staff/dev-login")
async def staff_dev_login(body: DevStaffLogin, response: Response, db: AsyncSession = Depends(get_db)):
    if settings.auth_type != "no_password":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not available.")
    user = await _find(db, body.email, UserKind.STAFF)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "No active staff account for that email.")
    _set_cookie(response, user)
    return {"ok": True}


@router.get("/entra/login")
async def entra_login(request: Request):
    if settings.auth_type != "entra":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not available.")
    return await oauth.entra.authorize_redirect(request, settings.entra_redirect_uri)


@router.get("/entra/callback")
async def entra_callback(request: Request, db: AsyncSession = Depends(get_db)):
    if settings.auth_type != "entra":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not available.")
    token = await oauth.entra.authorize_access_token(request)
    claims = token.get("userinfo") or {}
    email = (claims.get("email") or claims.get("preferred_username") or "").lower()
    user = await _find(db, email, UserKind.STAFF) if email else None
    if user is None:
        log.warning("Entra sign-in for unprovisioned user %s", email)
        return RedirectResponse(f"{settings.frontend_base_url}/login?error=not_provisioned")
    if claims.get("oid") and not user.entra_oid:
        user.entra_oid = claims["oid"]
    response = RedirectResponse(f"{settings.frontend_base_url}/work")
    _set_cookie(response, user)
    return response


@router.post("/logout")
async def logout(response: Response):
    response.delete_cookie(SESSION_COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/me")
async def me(actor: Actor = Depends(get_actor), db: AsyncSession = Depends(get_db)):
    u = actor.user
    data = {"id": str(u.id), "email": u.email, "full_name": u.full_name, "kind": u.kind,
            "roles": sorted(actor.roles), "firm_name": settings.firm_name}
    if actor.is_staff:
        teams = (await db.execute(select(Team).where(Team.id.in_(actor.team_ids)))).scalars().all() if actor.team_ids else []
        data["teams"] = [{"id": str(t.id), "name": t.name, "is_lead": t.id in actor.lead_team_ids} for t in teams]
    else:
        orgs = (await db.execute(select(Organisation).where(Organisation.id.in_(actor.org_ids)))).scalars().all() if actor.org_ids else []
        data["organisations"] = [{"id": str(o.id), "name": o.name, "is_admin": o.id in actor.admin_org_ids} for o in orgs]
    return data
