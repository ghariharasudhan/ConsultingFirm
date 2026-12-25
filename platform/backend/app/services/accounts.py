"""Users and their password links."""

from datetime import timedelta

from fastapi import BackgroundTasks
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.db import utcnow
from app.core.errors import DomainError, InvalidInput
from app.core.security import hash_link_token, hash_password, new_link_token, password_problem
from app.models import PasswordToken, User
from app.services import email


def normalise_email(value: str) -> str:
    return value.strip().lower()


async def user_by_email(db: AsyncSession, value: str) -> User | None:
    return (await db.execute(select(User).where(func.lower(User.email) == normalise_email(value)))).scalar_one_or_none()


async def password_link(db: AsyncSession, user: User, purpose: str) -> str:
    """A one-time link to set or reset the password. Older unused links for the user stop working."""
    now = utcnow()
    await db.execute(update(PasswordToken).where(PasswordToken.user_id == user.id, PasswordToken.used_at.is_(None))
                     .values(used_at=now))
    raw, hashed = new_link_token()
    db.add(PasswordToken(user_id=user.id, token_hash=hashed, purpose=purpose, created_at=now,
                         expires_at=now + timedelta(hours=settings.password_link_hours)))
    await db.flush()
    return f"{settings.frontend_base_url}/set-password?token={raw}"


def send_set_password(tasks: BackgroundTasks, user: User, link: str, intro: str) -> None:
    email.send(tasks, user.email, f"Set your password – {settings.firm_name}",
               f"Hello {user.full_name},\n\n{intro}\n\nYour user ID is {user.email}.\n"
               f"Set your password here (the link works for {settings.password_link_hours} hours, once):\n{link}")


async def token_user(db: AsyncSession, raw: str) -> tuple[PasswordToken, User]:
    t = (await db.execute(select(PasswordToken).where(PasswordToken.token_hash == hash_link_token(raw)))).scalar_one_or_none()
    if t is None or t.used_at is not None or t.expires_at < utcnow():
        raise DomainError("This link has expired or was already used. Ask for a new one.", code="link_invalid",
                          status_code=410)
    user = await db.get(User, t.user_id)
    if user is None or not user.is_active:
        raise DomainError("This account is not active.", code="link_invalid", status_code=410)
    return t, user


async def set_password(db: AsyncSession, raw: str, password: str) -> User:
    t, user = await token_user(db, raw)
    if problem := password_problem(password):
        raise InvalidInput(problem)
    user.password_hash = hash_password(password)
    t.used_at = utcnow()
    return user
