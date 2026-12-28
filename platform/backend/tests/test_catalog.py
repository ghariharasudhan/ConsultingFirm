import uuid

from sqlalchemy import select

from app.core.db import AsyncSessionLocal
from app.models import DocumentType, Service, ServiceNote, Team
from app.seed.catalog import DATA_FILE, catalog_data, load_catalog
from tests.conftest import ADMIN_EMAIL, form, pdf
from tests.helpers import register_and_approve, world

DATA = catalog_data()


def test_catalog_file_is_consistent():
    assert "kanakku" not in DATA_FILE.read_text(encoding="utf-8").lower()
    codes = {t["code"] for t in DATA["document_types"]}
    assert len(DATA["services"]) == 228 == len({s["slug"] for s in DATA["services"]})
    for s in DATA["services"]:
        names = [d["name"].lower() for d in s["documents"]]
        assert s["steps"] and len(set(names)) == len(names), s["slug"]
        assert all(d["types"] and set(d["types"]) <= codes and d["explanation"] for d in s["documents"]), s["slug"]
        t = s["timeline"]
        # A timeline is in days; without days, the condition explains why.
        assert t["max_days"] is not None or t["min_days"] is not None or t["condition"], s["slug"]
        assert not (t["min_days"] and t["max_days"]) or t["min_days"] <= t["max_days"], s["slug"]
        assert s["fees"] and all(f["amount_min"] is not None or f["amount_max"] is None for f in s["fees"]), s["slug"]


async def test_loading_again_changes_nothing():
    async with AsyncSessionLocal() as db:
        svc = (await db.execute(select(Service).where(Service.slug == "tax-audit"))).scalar_one()
        svc.team_id = other = (await db.execute(select(Team.id).where(Team.name == "GST Team"))).scalar_one()
        name = svc.name
        svc.name, svc.deployed = "Renamed by the admin", False
        assert set((await load_catalog(db)).values()) == {0}
        assert svc.name == "Renamed by the admin"
        added = await load_catalog(db, refresh=True)
        assert added["refreshed"] == 228 and added["services"] == 0
        assert svc.name == name and svc.deployed is False and svc.team_id == other   # kept on --refresh
        kinds = set((await db.execute(select(ServiceNote.kind))).scalars())
        assert kinds == {"eligibility", "deadline", "detail"}
        assert len((await db.execute(select(DocumentType))).scalars().all()) >= len(DATA["document_types"])
        await db.rollback()


async def test_a_category_hands_all_its_services_to_a_team(client, login):
    w = await world(login, client)
    admin, old = w["admin"], w["team"]
    other = (await admin.post("/admin/teams", json={"name": f"New {w['tag']}"}))["id"]
    _, rid, _ = await register_and_approve(w, client)
    cat = (await admin.get(f"/admin/services/{w['service_id']}"))["category_id"]

    async def service_team():
        return (await admin.get(f"/admin/services/{w['service_id']}"))["team_id"]

    async def row():
        return next(c for c in await admin.get("/admin/categories") if c["id"] == cat)

    body = {"name": f"GST {w['tag']}", "sort": 0}
    assert (await admin.put(f"/admin/categories/{cat}", json={**body, "team_id": other}))["moved"] == 1
    assert await service_team() == other
    assert [(t["team_id"], t["services"]) for t in (await row())["teams"]] == [(other, 1)]
    assert "team_id" not in await row()                                               # nothing kept on the category
    assert (await admin.get(f"/work/requests/{rid}"))["team"]["id"] == old          # existing requests stay

    # Saving without a team leaves the services where they are.
    assert (await admin.put(f"/admin/categories/{cat}", json=body))["moved"] == 0
    assert await service_team() == other
    off = (await admin.post("/admin/teams", json={"name": f"Off {w['tag']}", "is_active": False}))["id"]
    await admin.put(f"/admin/categories/{cat}", json={**body, "team_id": off}, expect=422)
    await admin.put(f"/admin/categories/{cat}", json={**body, "team_id": rid}, expect=422)
    assert await service_team() == other


async def test_only_deployed_services_are_public(client, login):
    anon, admin = await client(), await login(ADMIN_EMAIL)
    slugs = {s["slug"] for s in await anon.get("/public/catalog/services")}
    assert {s["slug"] for s in DATA["services"] if s["deployed"]} <= slugs
    assert not {s["slug"] for s in DATA["services"] if not s["deployed"]} & slugs
    rows = {s["slug"]: s for s in await admin.get("/admin/services")}
    assert {s["slug"] for s in DATA["services"]} <= rows.keys()

    hidden = "trust-registration"
    await anon.get(f"/public/catalog/services/{hidden}", expect=404)
    await admin.put(f"/admin/services/{rows[hidden]['id']}/deployed", json={"deployed": True})
    s = await anon.get(f"/public/catalog/services/{hidden}")
    assert s["timeline"] == {"min_days": 10, "max_days": 15, "working_days": True, "condition": "Varies by state Sub-Registrar"}
    assert s["eligibility"] and s["details"] and s["fees"] and all(d["types"] for d in s["documents"])
    await admin.put(f"/admin/services/{rows[hidden]['id']}/deployed", json={"deployed": False})
    await anon.get(f"/public/catalog/services/{hidden}", expect=404)


async def test_every_service_can_be_saved_from_the_editor(login):
    """What the editor loads must be accepted back unchanged."""
    admin = await login(ADMIN_EMAIL)
    rows = await admin.get("/admin/services")
    for slug in ("private-limited-company-registration", "fssai", "gst-audit", "company-search"):
        sid = next(r["id"] for r in rows if r["slug"] == slug)
        d = await admin.get(f"/admin/services/{sid}")
        body = {**d, **{f"timeline_{k}": v for k, v in d["timeline"].items()},
                "documents": [{**x, "types": [t["code"] for t in x["types"]]} for x in d["documents"]]}
        await admin.put(f"/admin/services/{sid}", json=body)
        again = await admin.get(f"/admin/services/{sid}")
        for x in (d, again):
            for row in x["documents"] + x["fields"]:
                row.pop("id")
        assert again == d


async def test_uploads_need_an_accepted_document_type(login, client):
    w = await world(login, client)
    cust, _, _ = await register_and_approve(w, client)
    data = form({"service_id": w["service_id"], "answers": [{"field_id": w["field_id"], "value": "2024-25"}]})
    send = lambda docs, types, **kw: cust.post("/portal/requests", data={**data, "file_docs": docs, "file_types": types},  # noqa: E731
                                               files=[("files", pdf()) for _ in docs], **kw)
    await send(["Sales register"], [], expect=422)
    await send(["Sales register"], ["PAN_CARD"], expect=422)
    out = await send(["Sales register", "Other"], ["SALES_PURCHASE_REGISTER", "OTHER"])
    r = await cust.get(f"/portal/requests/{out['id']}")
    docs = {d["name"]: d for d in r["documents"]}
    assert docs["Other"]["files"][0]["document_type"] == "Other document"

    fs = docs["Audited financial statements"]
    url = f"/portal/requests/{out['id']}/documents/{fs['id']}/files"
    await cust.post(url, data={"document_type": "PAN_CARD"}, files={"file": pdf()}, expect=422)
    await cust.post(url, data={"document_type": "AUDIT_REPORT"}, files={"file": pdf()})
    r = await cust.get(f"/portal/requests/{out['id']}")
    fs = next(d for d in r["documents"] if d["id"] == fs["id"])
    assert [f["document_type"] for f in fs["files"]] == ["Audit report / auditor's certificate"]


async def test_document_type_master(login):
    admin = await login(ADMIN_EMAIL)
    name = f"Ration card {uuid.uuid4().hex[:6]}"
    t = await admin.post("/admin/document-types", json={"name": name})
    assert t["code"].startswith("RATION_CARD_")
    await admin.post("/admin/document-types", json={"name": name.upper()}, expect=409)
    await admin.put(f"/admin/document-types/{t['id']}", json={"name": name, "is_active": False})
    row = next(x for x in await admin.get("/admin/document-types") if x["id"] == t["id"])
    assert row["is_active"] is False and row["used"] == 0
