import uuid
from datetime import date

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Counter


async def next_value(db: AsyncSession, firm_id: uuid.UUID, key: str) -> int:
    """Gap-free counter. Row-locked on Postgres so concurrent transactions serialise."""
    row = (await db.execute(
        select(Counter).where(Counter.firm_id == firm_id, Counter.key == key).with_for_update()
    )).scalar_one_or_none()
    if row is None:
        row = Counter(firm_id=firm_id, key=key, value=0)
        db.add(row)
    row.value += 1
    await db.flush()
    return row.value


def financial_year(d: date) -> str:
    """Indian financial year label, e.g. 2026-27 for any date from 1 Apr 2026 to 31 Mar 2027."""
    start = d.year if d.month >= 4 else d.year - 1
    return f"{start}-{str(start + 1)[-2:]}"


async def next_request_number(db: AsyncSession, firm_id: uuid.UUID, today: date) -> str:
    n = await next_value(db, firm_id, f"SR-{today.year}")
    return f"SR-{today.year}-{n:06d}"


async def next_invoice_number(db: AsyncSession, firm_id: uuid.UUID, today: date) -> str:
    fy = financial_year(today)
    n = await next_value(db, firm_id, f"INV-{fy}")
    return f"INV/{fy}/{n:04d}"
