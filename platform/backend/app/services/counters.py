from datetime import date

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Counter


async def next_value(db: AsyncSession, key: str) -> int:
    """Gap-free counter. Row-locked on Postgres so concurrent transactions serialise."""
    row = (await db.execute(select(Counter).where(Counter.key == key).with_for_update())).scalar_one_or_none()
    if row is None:
        row = Counter(key=key, value=0)
        db.add(row)
    row.value += 1
    await db.flush()
    return row.value


async def next_request_number(db: AsyncSession, today: date) -> str:
    return f"SR-{today.year}-{await next_value(db, f'SR-{today.year}'):06d}"


async def next_registration_number(db: AsyncSession, today: date) -> str:
    return f"REG-{today.year}-{await next_value(db, f'REG-{today.year}'):04d}"


async def next_customer_number(db: AsyncSession) -> str:
    return f"CUST-{await next_value(db, 'CUST'):06d}"
