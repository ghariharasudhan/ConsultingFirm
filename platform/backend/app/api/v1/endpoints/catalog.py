"""Service catalog.

/catalog/*         signed-in users (portal and workspace)
/public/catalog/*  the public website, no session. Shows only active services
                   and only the fields a prospective client should see.
"""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_actor
from app.core.db import get_db
from app.core.errors import NotFound
from app.models import Firm, Service, ServiceCategory, ServiceChecklistItem, ServiceStepItem, ServiceVersion
from app.services.actor import Actor

router = APIRouter(prefix="/catalog", tags=["catalog"])
public_router = APIRouter(prefix="/public/catalog", tags=["public"])


def _card(s: Service, v: ServiceVersion, c: ServiceCategory) -> dict:
    return {"id": str(s.id), "code": s.code, "slug": s.slug, "name": s.name, "icon": s.icon,
            "category": c.name, "category_code": c.code, "summary": v.summary, "timeline": v.timeline_text,
            "turnaround_days": v.turnaround_days, "fee_text": v.fee_text,
            "base_fee": str(v.base_fee) if v.base_fee is not None else None, "requires_estimate": v.requires_estimate}


async def site_firm_id(db: AsyncSession) -> uuid.UUID:
    """The firm the public website belongs to. One firm per deployment today; with
    multiple firms this would resolve from the request's host name."""
    firm_id = (await db.execute(select(Firm.id).order_by(Firm.created_at).limit(1))).scalar_one_or_none()
    if firm_id is None:
        raise NotFound("Site not configured.")
    return firm_id


async def _categories(db: AsyncSession, firm_id: uuid.UUID) -> list[dict]:
    rows = (await db.execute(select(ServiceCategory).where(ServiceCategory.firm_id == firm_id)
                             .order_by(ServiceCategory.sort, ServiceCategory.name))).scalars()
    return [{"id": str(c.id), "code": c.code, "name": c.name, "icon": c.icon} for c in rows]


async def _services(db: AsyncSession, firm_id: uuid.UUID) -> list[dict]:
    rows = (await db.execute(
        select(Service, ServiceVersion, ServiceCategory)
        .join(ServiceVersion, ServiceVersion.id == Service.current_version_id)
        .join(ServiceCategory, ServiceCategory.id == Service.category_id)
        .where(Service.firm_id == firm_id, Service.is_active.is_(True))
        .order_by(ServiceCategory.sort, Service.name)
    )).all()
    return [_card(s, v, c) for s, v, c in rows]


async def _service_detail(db: AsyncSession, firm_id: uuid.UUID, slug: str) -> dict:
    row = (await db.execute(
        select(Service, ServiceVersion, ServiceCategory)
        .join(ServiceVersion, ServiceVersion.id == Service.current_version_id)
        .join(ServiceCategory, ServiceCategory.id == Service.category_id)
        .where(Service.firm_id == firm_id, Service.slug == slug, Service.is_active.is_(True))
    )).first()
    if row is None:
        raise NotFound("Service not found.")
    s, v, c = row
    docs = (await db.execute(select(ServiceChecklistItem).where(ServiceChecklistItem.version_id == v.id)
                             .order_by(ServiceChecklistItem.sort))).scalars()
    steps = (await db.execute(select(ServiceStepItem).where(ServiceStepItem.version_id == v.id)
                              .order_by(ServiceStepItem.sort))).scalars()
    return {**_card(s, v, c), "description": v.description, "eligibility": v.eligibility,
            "needs_financial_year": v.needs_financial_year, "payment_stage": v.payment_stage,
            "documents": [{"name": d.name, "description": d.description, "mandatory": d.mandatory,
                           "cardinality": d.cardinality} for d in docs],
            "steps": [{"name": st.name} for st in steps]}


# --------------------------------------------------------------------------- signed-in

@router.get("/categories")
async def categories(actor: Actor = Depends(get_actor), db: AsyncSession = Depends(get_db)):
    return await _categories(db, actor.firm_id)


@router.get("/services")
async def services(actor: Actor = Depends(get_actor), db: AsyncSession = Depends(get_db)):
    return await _services(db, actor.firm_id)


@router.get("/services/{slug}")
async def service_detail(slug: str, actor: Actor = Depends(get_actor), db: AsyncSession = Depends(get_db)):
    return await _service_detail(db, actor.firm_id, slug)


# --------------------------------------------------------------------------- public website

@public_router.get("/categories")
async def public_categories(db: AsyncSession = Depends(get_db)):
    return await _categories(db, await site_firm_id(db))


@public_router.get("/services")
async def public_services(db: AsyncSession = Depends(get_db)):
    return await _services(db, await site_firm_id(db))


@public_router.get("/services/{slug}")
async def public_service_detail(slug: str, db: AsyncSession = Depends(get_db)):
    return await _service_detail(db, await site_firm_id(db), slug)
