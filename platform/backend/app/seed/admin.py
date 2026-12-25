"""Set up a fresh database: the system statuses, the Administrator role, one admin user
and the service catalog (teams, categories, services; see app/seed/catalog.py).
No customers or requests are created.

    python -m app.seed.admin --email admin@yourfirm.in --name "Your Name"   [--no-catalog]

Without --password a one-time set-password link is printed (and emailed when SMTP is set).
Running it again is safe: existing rows are left alone.
"""

import argparse
import asyncio
import os

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import AsyncSessionLocal
from app.core.security import hash_password, password_problem
from app.models import Role, User, UserRole
from app.seed.catalog import load_catalog, summary_line
from app.services import accounts, permissions as P
from app.services.statuses import ensure_defaults


async def ensure_admin_role(db: AsyncSession) -> Role:
    role = (await db.execute(select(Role).where(Role.is_system.is_(True)))).scalar_one_or_none()
    if role is None:
        role = Role(name=P.ADMIN_ROLE_NAME, description="Every permission", is_system=True)
        db.add(role)
    role.permissions = sorted(P.ALL)
    await db.flush()
    return role


async def setup(db: AsyncSession, email: str, name: str, password: str | None) -> str | None:
    await ensure_defaults(db)
    role = await ensure_admin_role(db)
    user = await accounts.user_by_email(db, email)
    if user is None:
        user = User(email=accounts.normalise_email(email), full_name=name, kind="staff")
        db.add(user)
        await db.flush()
    if (await db.execute(select(UserRole).where(UserRole.user_id == user.id, UserRole.role_id == role.id))).first() is None:
        db.add(UserRole(user_id=user.id, role_id=role.id))
    if password:
        if problem := password_problem(password):
            raise SystemExit(problem)
        user.password_hash = hash_password(password)
        return None
    return await accounts.password_link(db, user, "set")


async def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--email", required=True)
    ap.add_argument("--name", default="Administrator")
    ap.add_argument("--password", default=os.environ.get("ADMIN_PASSWORD"))
    ap.add_argument("--no-catalog", action="store_true", help="skip loading the service catalog")
    args = ap.parse_args()
    async with AsyncSessionLocal() as db:
        link = await setup(db, args.email, args.name, args.password)
        added = None if args.no_catalog else await load_catalog(db)
        await db.commit()
    print(f"Admin user {args.email} is ready.")
    if added:
        print(summary_line(added))
    if link:
        print(f"Set the password here (valid once): {link}")


if __name__ == "__main__":
    asyncio.run(main())
