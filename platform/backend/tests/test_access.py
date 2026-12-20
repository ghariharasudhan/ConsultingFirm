"""Authorization: every route is protected, and data is scoped to the caller."""

from fastapi.routing import APIRoute

from app.main import app
from tests.test_lifecycle import MEENA, PRIYA, create_and_submit

PUBLIC = {"/health", "/api/v1/auth/config", "/api/v1/auth/customer/login", "/api/v1/auth/staff/dev-login",
          "/api/v1/auth/entra/login", "/api/v1/auth/entra/callback", "/api/v1/auth/logout",
          "/api/v1/public/enquiries", "/api/v1/public/catalog/categories", "/api/v1/public/catalog/services",
          "/api/v1/public/catalog/services/{slug}"}


def _dependency_names(route: APIRoute) -> set[str]:
    names, stack = set(), list(route.dependant.dependencies)
    while stack:
        d = stack.pop()
        names.add(getattr(d.call, "__name__", ""))
        stack.extend(d.dependencies)
    return names


def test_every_route_requires_a_session():
    unprotected = [r.path for r in app.routes if isinstance(r, APIRoute) and r.path not in PUBLIC
                   and "get_actor" not in _dependency_names(r)]
    assert unprotected == []


async def test_anonymous_is_rejected(anon):
    r = await anon.get("/api/v1/portal/requests")
    assert r.status_code == 401 and r.json()["error"]["code"] == "unauthenticated"


async def test_customer_cannot_see_another_customers_request(login):
    priya, meena = await login(PRIYA), await login(MEENA)
    rid = await create_and_submit(priya, "MSME")
    r = await meena.c.get(f"/api/v1/portal/requests/{rid}")
    assert r.status_code == 404
    assert rid not in [x["id"] for x in await meena.get("/portal/requests")]


async def test_customer_cannot_use_staff_or_finance_api(login):
    priya = await login(PRIYA)
    assert (await priya.c.get("/api/v1/work/queue")).status_code == 403
    assert (await priya.c.get("/api/v1/finance/invoices")).status_code == 403


async def test_staff_scoped_to_their_team(login):
    priya, karthik, vignesh = await login(PRIYA), await login("karthik"), await login("vignesh")
    rid = await create_and_submit(priya, "GST-LUT", financial_year="2026-27")  # GST team
    assert (await vignesh.c.get(f"/api/v1/work/requests/{rid}")).status_code == 404
    r = await vignesh.c.post(f"/api/v1/work/requests/{rid}/allocate", json={})
    assert r.status_code == 404
    await karthik.post(f"/work/requests/{rid}/allocate", json={})


async def test_member_cannot_take_someone_elses_request_or_reassign(login):
    priya, karthik, divya = await login(PRIYA), await login("karthik"), await login("divya")
    rid = await create_and_submit(priya, "GST-LUT", financial_year="2026-27")
    await karthik.post(f"/work/requests/{rid}/allocate", json={})
    r = await divya.c.post(f"/api/v1/work/requests/{rid}/allocate", json={})
    assert r.status_code == 409 and r.json()["error"]["code"] == "already_allocated"
    me = await divya.get("/auth/me")
    r = await karthik.c.post(f"/api/v1/work/requests/{rid}/allocate", json={"assignee_id": me["id"]})
    assert r.status_code == 403  # only the team lead reassigns
    lead = await login("lakshmi")
    await lead.post(f"/work/requests/{rid}/allocate", json={"assignee_id": me["id"]})


async def test_internal_notes_never_reach_the_customer(login):
    priya, karthik = await login(PRIYA), await login("karthik")
    rid = await create_and_submit(priya, "GST-LUT", financial_year="2026-27")
    await karthik.post(f"/work/requests/{rid}/allocate", json={})
    await karthik.post(f"/work/requests/{rid}/notes", json={"body": "SECRET-NOTE customer seems unsure"})
    raw = (await priya.c.get(f"/api/v1/portal/requests/{rid}")).text
    assert "SECRET-NOTE" not in raw and "notes" not in (await priya.get(f"/portal/requests/{rid}"))
    assert "karthik" not in raw.lower()  # staff names are not exposed in the customer timeline


async def test_stale_write_is_rejected(login):
    priya, karthik = await login(PRIYA), await login("karthik")
    rid = await create_and_submit(priya, "GST-LUT", financial_year="2026-27")
    d = await karthik.get(f"/work/requests/{rid}")
    await karthik.post(f"/work/requests/{rid}/allocate", json={"row_version": d["row_version"]})
    r = await karthik.c.post(f"/api/v1/work/requests/{rid}/steps/{d['steps'][0]['id']}/complete",
                             json={"row_version": d["row_version"]})
    assert r.status_code == 409 and r.json()["error"]["code"] == "stale"


async def test_public_catalog_and_enquiry(anon, login):
    services = (await anon.get("/api/v1/public/catalog/services")).json()
    assert len(services) >= 10 and "id" in services[0]
    slug = services[0]["slug"]
    assert (await anon.get(f"/api/v1/public/catalog/services/{slug}")).json()["documents"]
    r = await anon.post("/api/v1/public/enquiries", json={
        "name": "Test Lead", "email": "lead@example.com", "message": "Please call me about GST.",
        "service_id": services[0]["id"]})
    assert r.status_code == 201
    lead = await login("lakshmi")
    assert any("Test Lead" in n["title"] for n in (await lead.get("/notifications"))["items"])
    bad = await anon.post("/api/v1/public/enquiries", json={"name": "x", "email": "nope", "message": "hi"})
    assert bad.status_code == 422
