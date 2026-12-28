"""Password hashing, session tokens and one-time link tokens."""

import base64
import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt

from app.core.config import settings

SESSION_COOKIE_NAME = "cf_session"
_ALGORITHM = "HS256"

# scrypt parameters (OWASP-recommended minimums for interactive logins).
_N, _R, _P, _DKLEN = 2**15, 8, 1, 32

MIN_PASSWORD_LENGTH = 10


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=_DKLEN, maxmem=64 * 1024 * 1024)
    return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(digest).decode()


def verify_password(password: str, stored: str | None) -> bool:
    if not stored or not stored.startswith("scrypt$"):
        return False
    try:
        _, salt_b64, digest_b64 = stored.split("$")
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(digest_b64)
    except ValueError:
        return False
    actual = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=len(expected), maxmem=64 * 1024 * 1024)
    return hmac.compare_digest(actual, expected)


def password_problem(password: str) -> str | None:
    """The reason a new password is not accepted, or None."""
    if len(password) < MIN_PASSWORD_LENGTH:
        return f"Use at least {MIN_PASSWORD_LENGTH} characters."
    if not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        return "Use at least one letter and one number."
    return None


@dataclass
class SessionClaims:
    user_id: UUID
    acting_as: UUID | None = None  # "Work as": the staff member the signed-in administrator works as
    remember: bool = True          # keep the cookie after the browser closes


def create_session_token(user_id: UUID, acting_as: UUID | None = None, remember: bool = True) -> str:
    now = datetime.now(UTC)
    payload = {"sub": str(user_id), "iat": now, "exp": now + timedelta(minutes=settings.session_ttl_minutes), "rem": remember}
    if acting_as:
        payload["act"] = str(acting_as)
    return jwt.encode(payload, settings.session_secret, algorithm=_ALGORITHM)


def decode_session_token(token: str) -> SessionClaims | None:
    try:
        payload = jwt.decode(token, settings.session_secret, algorithms=[_ALGORITHM])
        act = payload.get("act")
        return SessionClaims(UUID(payload["sub"]), UUID(act) if act else None, bool(payload.get("rem", True)))
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def new_link_token() -> tuple[str, str]:
    """A random token for an emailed link, and the hash that is stored. Only the hash is kept."""
    raw = secrets.token_urlsafe(32)
    return raw, hash_link_token(raw)


def hash_link_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()
