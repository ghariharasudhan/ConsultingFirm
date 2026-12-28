"""Authorization: every route is protected, and data is scoped to the caller."""

from fastapi.routing import APIRoute

from app.main import app
from tests.conftest import ADMIN_EMAIL
from tests.helpers import register_and_approve, world

PUBLIC = {"/health", "/api/v1/auth/config", "/api/v1/auth/login", "/api/v1/auth/logout", "/api/v1/auth/forgot-password",
          "/api/v1/auth/password-link", "/api/v1/auth/set-password", "/api/v1/public/enquiries",
          "/api/v1/public/registrations", "/api/v1/public/catalog/categories", "/api/v1/public/catalog/services",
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
                   and not {"get_actor", "get_signed_in"} & _dependency_names(r)]
    assert unprotected == []


async def test_anonymous_is_rejected(client):
    anon = await client()
    r = await anon.get("/portal/requests", expect=401)
    assert r["error"]["code"] == "unauthenticated"


async def test_wrong_password_and_unknown_email_look_the_same(client):
    anon = await client()
    a = await anon.post("/auth/login", expect=401, json={"email": ADMIN_EMAIL, "password": "nope-nope-1"})
    b = await anon.post("/auth/login", expect=401, json={"email": "nobody@x.example.com", "password": "nope-nope-1"})
    assert a == b
    assert await anon.post("/auth/forgot-password", json={"email": "nobody@x.example.com"}) == {"ok": True}


async def test_customers_and_staff_are_scoped(login, client):
    w = await world(login, client)
    c1, rid, _ = await register_and_approve(w, client)
    c2, _, _ = await register_and_approve(w, client)
    await c2.get(f"/portal/requests/{rid}", expect=404)
    await c1.get("/work/requests", expect=403)
    await c1.get("/admin/users", expect=403)
    await w["outsider"].get(f"/work/requests/{rid}", expect=404)       # another team
    await w["agent"].get("/admin/users", expect=403)                   # no admin permission
    await w["agent"].get("/work/registrations", expect=403)            # no approval permission
    await w["finance"].post(f"/work/requests/{rid}/allocate", json={}, expect=403)


async def test_only_the_lead_allocates_to_someone_else(login, client):
    w = await world(login, client)
    _, rid, _ = await register_and_approve(w, client)
    divya = await w["agent2"].get("/auth/me")
    await w["agent2"].post(f"/work/requests/{rid}/allocate", json={})
    r = await w["agent"].get(f"/work/requests/{rid}")
    assert r["assignee"]["name"] == "Divya"
    lakshmi = await w["agent"].get("/auth/me")
    await w["agent2"].post(f"/work/requests/{rid}/allocate", json={"assignee_id": lakshmi["id"]}, expect=403)
    await w["agent"].post(f"/work/requests/{rid}/allocate", json={"assignee_id": divya["id"]})
    # Someone not allocated cannot act on the request.
    doc = r["documents"][0]["id"]
    await w["agent"].post(f"/work/requests/{rid}/documents/{doc}/review", json={"state": "reviewed"}, expect=403)


async def test_my_work_shows_new_requests_to_whoever_allocates_them(login, client):
    w = await world(login, client)
    _, rid, _ = await register_and_approve(w, client)

    async def sees(who):
        return rid in {r["id"] for r in await w[who].get("/work/requests?view=my")}

    assert await sees("admin") and await sees("agent")                 # view_all, and the team lead
    assert not await sees("agent2") and not await sees("outsider")     # a member uses the team queue
    await w["agent2"].post(f"/work/requests/{rid}/allocate", json={})
    assert await sees("agent2")
    assert not await sees("admin") and not await sees("agent")


async def test_last_admin_cannot_lock_everyone_out(login):
    admin = await login(ADMIN_EMAIL)
    me = next(u for u in await admin.get("/admin/users") if u["email"] == ADMIN_EMAIL)
    r = await admin.put(f"/admin/users/{me['id']}", expect=409, json={
        "full_name": "Admin", "email": ADMIN_EMAIL, "role_ids": [], "teams": []})
    assert r["error"]["code"] == "last_admin"
