"""The public service catalog: the website, the "Request a service" page and the portal all read it.
Only deployed services appear."""

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.errors import NotFound
from app.models import Service, ServiceCategory, ServiceDocument, ServiceFee, ServiceField, ServiceNote, ServiceStep
from app.services import doctypes

router = APIRouter(prefix="/public/catalog", tags=["public"])


def timeline_out(s: Service) -> dict:
    return {"min_days": s.timeline_min_days, "max_days": s.timeline_max_days, "working_days": s.timeline_working_days,
            "condition": s.timeline_condition}


def fee_out(f: ServiceFee) -> dict:
    return {"kind": f.kind, "label": f.label, "amount_min": None if f.amount_min is None else str(f.amount_min),
            "amount_max": None if f.amount_max is None else str(f.amount_max), "unit": f.unit, "note": f.note}


def card(s: Service, c: ServiceCategory) -> dict:
    return {"id": s.id, "slug": s.slug, "name": s.name, "summary": s.summary, "timeline": timeline_out(s),
            "category": {"id": c.id, "name": c.name}}


async def _deployed(db: AsyncSession):
    return (await db.execute(
        select(Service, ServiceCategory).join(ServiceCategory, ServiceCategory.id == Service.category_id)
        .where(Service.deployed.is_(True)).order_by(ServiceCategory.sort, ServiceCategory.name, Service.sort, Service.name)
    )).all()


@router.get("/categories")
async def categories(db: AsyncSession = Depends(get_db)):
    seen = {}
    for s, c in await _deployed(db):
        seen.setdefault(c.id, {"id": c.id, "name": c.name, "count": 0})["count"] += 1
    return list(seen.values())


@router.get("/services")
async def services(db: AsyncSession = Depends(get_db)):
    return [card(s, c) for s, c in await _deployed(db)]


async def service_detail(db: AsyncSession, service: Service) -> dict:
    c = await db.get(ServiceCategory, service.category_id)
    fields = (await db.execute(select(ServiceField).where(ServiceField.service_id == service.id)
                               .order_by(ServiceField.sort))).scalars().all()
    docs = (await db.execute(select(ServiceDocument).where(ServiceDocument.service_id == service.id)
                             .order_by(ServiceDocument.sort))).scalars().all()
    accepted = await doctypes.for_service_documents(db, service.id)
    fees = (await db.execute(select(ServiceFee).where(ServiceFee.service_id == service.id).order_by(ServiceFee.sort))).scalars()
    notes = {"eligibility": [], "deadline": [], "detail": []}
    for n in (await db.execute(select(ServiceNote).where(ServiceNote.service_id == service.id)
                               .order_by(ServiceNote.sort))).scalars():
        notes[n.kind].append(n.text)
    steps = (await db.execute(select(ServiceStep.name).where(ServiceStep.service_id == service.id)
                              .order_by(ServiceStep.sort))).scalars().all()
    if service.uses_estimate:
        payment = "Estimate first, then an advance" if service.uses_advance else "Estimate first"
    elif service.uses_advance:
        payment = "Paid in advance"
    else:
        payment = "Paid on delivery" if service.uses_pre_delivery or service.uses_final else None
    return {**card(service, c), "description": service.description, "payment_text": payment,
            "fields": [{"id": f.id, "label": f.label, "kind": f.kind, "options": f.options, "required": f.required}
                       for f in fields],
            "documents": [{"id": d.id, "name": d.name, "explanation": d.explanation, "required": d.required,
                           "types": [doctypes.type_out(t) for t in accepted[d.id]]} for d in docs],
            "steps": list(steps), "fees": [fee_out(f) for f in fees], "eligibility": notes["eligibility"],
            "deadlines": notes["deadline"], "details": notes["detail"]}


@router.get("/services/{slug}")
async def service(slug: str, db: AsyncSession = Depends(get_db)):
    s = (await db.execute(select(Service).where(Service.slug == slug, Service.deployed.is_(True)))).scalar_one_or_none()
    if s is None:
        raise NotFound("Service not found.")
    return await service_detail(db, s)
