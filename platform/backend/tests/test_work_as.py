from tests.conftest import ADMIN_EMAIL
from tests.helpers import register_and_approve, world


async def _id(admin, name, tag):
    return next(u["id"] for u in await admin.get("/admin/users") if u["email"] == f"{name}.{tag}@firm.example.com")


async def test_admin_works_as_a_staff_member(client, login):
    w = await world(login, client)
    _, rid, _ = await register_and_approve(w, client)
    admin = await login(ADMIN_EMAIL)
    agent = await _id(admin, "lakshmi", w["tag"])
    assert (await admin.get("/auth/me"))["can_work_as"] is True

    await admin.put("/auth/work-as", json={"user_id": agent})
    me = await admin.get("/auth/me")
    assert me["id"] == agent and me["permissions"] == ["work"] and me["can_work_as"] is True
    assert me["signed_in_user"]["full_name"] == "Admin"
    await admin.get("/admin/users", expect=403)                       # their permissions, not the admin's
    assert any(p["id"] == agent for p in await admin.get("/auth/work-as"))  # but can still switch

    await admin.post(f"/work/requests/{rid}/allocate", json={"assignee_id": agent})
    log = (await admin.get(f"/work/requests/{rid}"))["history"]
    assert any(e["by"] == "Lakshmi (by Admin)" for e in log)

    await admin.delete("/auth/work-as")
    me = await admin.get("/auth/me")
    assert me["full_name"] == "Admin" and me["signed_in_user"] is None


async def test_work_as_limits(client, login):
    w = await world(login, client)
    _, _, email = await register_and_approve(w, client)
    admin = await login(ADMIN_EMAIL)
    agent = await _id(admin, "lakshmi", w["tag"])
    await w["agent2"].put("/auth/work-as", json={"user_id": agent}, expect=403)
    await w["agent2"].get("/auth/work-as", expect=403)
    assert (await w["agent2"].get("/auth/me"))["can_work_as"] is False
    cust = (await (await login(email)).get("/auth/me"))["id"]
    await admin.put("/auth/work-as", json={"user_id": cust}, expect=404)

    # Someone deactivated while being worked as: the session is the admin's own again.
    second = await login(ADMIN_EMAIL)
    await second.put("/auth/work-as", json={"user_id": agent})
    u = next(u for u in await admin.get("/admin/users") if u["id"] == agent)
    await admin.put(f"/admin/users/{agent}", json={"full_name": u["full_name"], "email": u["email"], "is_active": False})
    assert (await second.get("/auth/me"))["full_name"] == "Admin"
