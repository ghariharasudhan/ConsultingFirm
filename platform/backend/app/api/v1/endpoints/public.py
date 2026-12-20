"""Public website endpoints (no session)."""

import logging
import time
import uuid
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.endpoints.catalog import site_firm_id
from app.core.db import get_db, utcnow
from app.core.errors import DomainError
from app.models import Service, User, UserRole
from app.models.enquiry import Enquiry
from app.models.enums import StaffRole
from app.services import activity

router = APIRouter(prefix="/public", tags=["public"])
log = logging.getLogger("app.public")

# Simple per-IP throttle for the contact form. Per process only; put a shared
# limit (e.g. at the load balancer / WAF) in front of production.
_WINDOW_S, _MAX_PER_WINDOW = 600, 5
_recent: dict[str, deque] = defaultdict(deque)


def _throttle(ip: str) -> None:
    now = time.monotonic()
    q = _recent[ip]
    while q and now - q[0] > _WINDOW_S:
        q.popleft()
    if len(q) >= _MAX_PER_WINDOW:
        raise DomainError("Too many messages. Please try again in a few minutes.", code="rate_limited", status_code=429)
    q.append(now)


class EnquiryIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=30)
    company: str | None = Field(default=None, max_length=200)
    service_id: uuid.UUID | None = None
    message: str = Field(min_length=5, max_length=4000)
    website: str | None = Field(default=None, max_length=200)  # honeypot: humans never see or fill it


@router.post("/enquiries", status_code=201)
async def create_enquiry(body: EnquiryIn, request: Request, db: AsyncSession = Depends(get_db)):
    ip = request.client.host if request.client else "unknown"
    if body.website:  # bot filled the hidden field: accept silently, store nothing
        log.info("Dropped bot enquiry from %s", ip)
        return {"ok": True}
    _throttle(ip)
    firm_id = await site_firm_id(db)
    service_name = None
    if body.service_id:
        svc = await db.get(Service, body.service_id)
        service_name = svc.name if svc and svc.firm_id == firm_id else None
    e = Enquiry(firm_id=firm_id, name=body.name.strip(), email=body.email, phone=body.phone, company=body.company,
                service_id=body.service_id if service_name else None, message=body.message.strip(), source_ip=ip,
                created_at=utcnow())
    db.add(e)
    await db.flush()
    # Let sales (finance + team leads for now) know in-app.
    recipients = (await db.execute(
        select(User.id).join(UserRole, UserRole.user_id == User.id)
        .where(User.firm_id == firm_id, User.is_active.is_(True),
               UserRole.role.in_([StaffRole.TEAM_LEAD, StaffRole.FINANCE, StaffRole.ADMIN]))
    )).scalars().all()
    await activity.notify(db, recipients, f"New website enquiry from {e.name}",
                          body=f"{service_name or 'General'} · {e.email}")
    return {"ok": True}
