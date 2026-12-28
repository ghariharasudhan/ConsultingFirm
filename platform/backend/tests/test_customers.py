from tests.helpers import register_and_approve, world
from tests.conftest import pdf


def _body(c, **changes):
    keys = ("name", "contact_name", "kind", "business_type", "pan", "gstin", "email", "phone", "city", "state")
    return {**{k: c[k] for k in keys}, "source": "phone", "note": None, **changes}


async def test_agent_updates_a_customer(client, login):
    w = await world(login, client)
    cust, rid, email = await register_and_approve(w, client)
    agent = w["agent"]
    row = next(c for c in await agent.get("/work/customers") if c["email"] == email)
    assert row["active_requests"] == 1 and row["name"] == "Meena Traders"
    url = f"/work/customers/{row['id']}"
    c = await agent.get(url)
    assert c["can_edit"] and c["contact_name"] == "Meena Kumar" and [r["id"] for r in c["requests"]] == [rid]

    await agent.put(url, json=_body(c, phone="9000000001", gstin="33abcde1234f1z5", email="accounts@meena.example.com",
                                    source="whatsapp", note="Sent a photo of the certificate"))
    c = await agent.get(url)
    assert c["phone"] == "9000000001" and c["gstin"] == "33ABCDE1234F1Z5" and c["email"] == "accounts@meena.example.com"
    assert c["login"]["email"] == email                                   # the user ID does not move
    u = c["updates"][0]
    assert u["source"] == "WhatsApp" and u["by"] == "Lakshmi" and u["note"].startswith("Sent a photo")
    assert {"label": "Mobile", "from": "9876543210", "to": "9000000001"} in u["changes"] and len(u["changes"]) == 3

    await agent.put(url, json=_body(c), expect=422)                        # nothing changed
    await agent.put(url, json=_body(c, pan="12345"), expect=422)
    await agent.put(url, json=_body(c, phone="1", source="telepathy"), expect=422)
    await agent.post(f"{url}/notes", json={"source": "phone", "note": "Will send bank statements on Monday"})
    assert (await agent.get(url))["updates"][0]["changes"] == []


async def test_who_sees_and_changes_customers(client, login):
    w = await world(login, client)
    cust, _, email = await register_and_approve(w, client)
    row = next(c for c in await w["admin"].get("/work/customers") if c["email"] == email)
    url = f"/work/customers/{row['id']}"
    c = await w["admin"].get(url)
    assert all(x["email"] != email for x in await w["outsider"].get("/work/customers"))
    await w["outsider"].get(url, expect=404)
    await w["outsider"].put(url, json=_body(c, phone="1"), expect=404)
    assert (await w["finance"].get(url))["can_edit"] is False
    await w["finance"].put(url, json=_body(c, phone="1"), expect=403)
    await cust.get("/work/customers", expect=403)


async def test_agent_adds_a_document_received_on_whatsapp(client, login):
    w = await world(login, client)
    cust, rid, _ = await register_and_approve(w, client)
    doc = next(d for d in (await w["agent"].get(f"/work/requests/{rid}"))["documents"] if not d["files"])
    url = f"/work/requests/{rid}/documents/{doc['id']}/files"
    data = {"document_type": doc["types"][0]["code"], "source": "whatsapp"}
    await w["agent"].post(url, data=data, files={"file": pdf("sales.pdf")}, expect=403)      # not allocated yet
    await w["agent"].post(f"/work/requests/{rid}/allocate", json={})
    await w["agent"].post(url, data=data, files={"file": pdf("sales.pdf")})
    seen = next(d for d in (await cust.get(f"/portal/requests/{rid}"))["documents"] if d["id"] == doc["id"])
    assert [f["filename"] for f in seen["files"]] == ["sales.pdf"]
    history = (await w["agent"].get(f"/work/requests/{rid}"))["history"]
    assert any("received by WhatsApp" in e["summary"] for e in history)
