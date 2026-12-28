"""Requests staff create for a customer, e.g. from an email."""

from tests.conftest import form, pdf
from tests.helpers import register_and_approve, world


async def _customer_id(w, email):
    return next(c["id"] for c in await w["admin"].get("/work/customers") if c["email"] == email)


def _new(w, customer_id, **changes):
    return form({"customer_id": customer_id, "source": "email", "service_id": w["service_id"], "note": "Asked by email on 24 Dec",
                 "answers": [{"field_id": w["field_id"], "value": "2024-25"}], "urgency": "Normal", **changes})


async def test_agent_creates_a_request_from_an_email(client, login, caplog):
    w = await world(login, client)
    cust, own_id, email = await register_and_approve(w, client)
    cid = await _customer_id(w, email)
    agent = w["agent"]
    caplog.set_level("INFO", logger="app.email")
    out = await agent.post("/work/requests", data={**_new(w, cid), "file_docs": ["Audited financial statements"],
                                                   "file_types": ["AUDIT_REPORT"]}, files=[("files", pdf("audit.pdf"))])
    assert out["can_open"] is True
    assert f"to={email} subject={out['number']}: request created for you" in caplog.text

    # The customer sees it, marked as created by us and without the agent's name.
    rows = {r["id"]: r for r in await cust.get("/portal/requests")}
    assert rows[out["id"]]["origin"] == {"by": "staff", "source": "Email"}
    assert rows[own_id]["origin"] == {"by": "customer", "source": None}
    seen = await cust.get(f"/portal/requests/{out['id']}")
    assert seen["origin"] == {"by": "staff", "source": "Email"} and "Lakshmi" not in str(seen)
    assert seen["timeline"][0]["by"] != "You" and "created for you" in seen["timeline"][0]["summary"]
    doc = next(d for d in seen["documents"] if d["name"] == "Audited financial statements")
    assert [f["filename"] for f in doc["files"]] == ["audit.pdf"]
    await cust.get(f"/files/{doc['files'][0]['id']}")

    # Staff see who created each one.
    rows = {r["id"]: r for r in await agent.get("/work/requests?view=team")}
    assert rows[out["id"]]["origin"] == {"by": "staff", "source": "Email", "name": "Lakshmi"}
    assert rows[own_id]["origin"] == {"by": "customer", "source": None, "name": "Meena Kumar"}
    detail = await agent.get(f"/work/requests/{out['id']}")
    assert detail["origin"]["name"] == "Lakshmi" and detail["status"]["code"] == "submitted"
    assert any("created for the customer" in e["summary"] for e in detail["history"])


async def test_who_may_create_and_what_is_checked(client, login):
    w = await world(login, client)
    cust, _, email = await register_and_approve(w, client)
    cid = await _customer_id(w, email)
    post = "/work/requests"
    await w["finance"].post(post, data=_new(w, cid), expect=403)
    await w["outsider"].post(post, data=_new(w, cid), expect=404)
    await cust.post(post, data=_new(w, cid), expect=403)
    await w["agent"].post(post, data=_new(w, cid, source=""), expect=422)
    await w["agent"].post(post, data=_new(w, cid, answers=[]), expect=422)
    # A customer cannot pass their own request off as created by staff.
    out = await cust.post("/portal/requests", data=_new(w, cid))
    assert (await cust.get(f"/portal/requests/{out['id']}"))["origin"]["by"] == "customer"
    # Whoever approves customers can create one too, though the request then belongs to the service team.
    assert (await w["approver"].post(post, data=_new(w, cid, source="phone")))["can_open"] is False
    assert len(await cust.get("/portal/requests")) == 3
