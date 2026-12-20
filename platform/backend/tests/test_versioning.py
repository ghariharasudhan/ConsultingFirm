"""A published catalog change never alters requests already created (AC-2)."""

from datetime import UTC, datetime

from sqlalchemy import select

from app.core.db import AsyncSessionLocal
from app.models import Service, ServiceChecklistItem, ServiceStepItem, ServiceVersion
from tests.test_lifecycle import PRIYA, service_id


async def test_new_version_does_not_change_existing_request(login):
    cust = await login(PRIYA)
    sid = await service_id(cust, "MSME")
    old = await cust.post("/portal/requests", json={"service_id": sid})
    old_docs = [d["name"] for d in (await cust.get(f"/portal/requests/{old['id']}"))["documents"]]

    async with AsyncSessionLocal() as db:
        svc = (await db.execute(select(Service).where(Service.code == "MSME"))).scalar_one()
        v1 = await db.get(ServiceVersion, svc.current_version_id)
        v2 = ServiceVersion(**{c.name: getattr(v1, c.name) for c in ServiceVersion.__table__.columns
                               if c.name not in {"id", "version", "created_at", "updated_at", "published_at"}},
                            version=2, published_at=datetime.now(UTC))
        db.add(v2)
        await db.flush()
        db.add(ServiceChecklistItem(version_id=v2.id, name="Udyam declaration (new rule)", sort=0))
        db.add(ServiceStepItem(version_id=v2.id, name="File", sort=0))
        svc.current_version_id = v2.id
        await db.commit()

    assert [d["name"] for d in (await cust.get(f"/portal/requests/{old['id']}"))["documents"]] == old_docs
    new = await cust.post("/portal/requests", json={"service_id": sid})
    assert [d["name"] for d in (await cust.get(f"/portal/requests/{new['id']}"))["documents"]] == [
        "Udyam declaration (new rule)"]
