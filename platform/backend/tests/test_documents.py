from tests.conftest import form, pdf
from tests.helpers import register_and_approve, world


async def test_a_document_not_received_cannot_be_reviewed(login, client):
    w = await world(login, client)
    agent = w["agent"]
    cust, _, _ = await register_and_approve(w, client)
    rid = (await cust.post("/portal/requests", data=form({
        "service_id": w["service_id"], "answers": [{"field_id": w["field_id"], "value": "2025-26"}]})))["id"]   # sent with no files
    url = f"/work/requests/{rid}"
    await agent.post(f"{url}/allocate", json={})
    needed, optional = (await agent.get(url))["documents"]
    assert needed["required"] and not optional["required"]

    r = await agent.post(f"{url}/documents/{needed['id']}/review", json={"state": "reviewed"}, expect=409)
    assert r["error"]["code"] == "not_received"
    r = await agent.post(f"{url}/documents-done", expect=409)
    assert needed["name"] in r["error"]["message"]

    async def upload():
        await cust.post(f"/portal/requests/{rid}/documents/{needed['id']}/files",
                        data={"document_type": needed["types"][0]["code"]}, files={"file": pdf("fs.pdf")})

    await upload()
    await agent.post(f"{url}/documents-done", expect=409)                                    # received, not checked
    await agent.post(f"{url}/documents/{needed['id']}/review", json={"state": "reviewed"})
    await upload()                                                                          # a second file: check again
    assert (await agent.get(url))["documents"][0]["review_state"] == "pending"
    await agent.post(f"{url}/documents-done", expect=409)
    await agent.post(f"{url}/documents/{needed['id']}/review", json={"state": "reviewed"})

    # Asking for the optional one holds the request until it arrives or the agent clears it.
    await agent.post(f"{url}/tickets", data={"kind": "external", "subject": "Sales register", "body": "Do you have it?",
                                             "document_id": optional["id"]})
    await agent.post(f"{url}/documents-done", expect=409)
    await agent.post(f"{url}/documents/{optional['id']}/review", json={"state": "pending"})
    await agent.post(f"{url}/documents-done")
    assert (await agent.get(url))["status"]["code"] == "estimate"


async def test_a_ticket_at_submitted_waits_for_the_customer(login, client):
    w = await world(login, client)
    agent = w["agent"]
    cust, rid, _ = await register_and_approve(w, client)
    url, portal = f"/work/requests/{rid}", f"/portal/requests/{rid}"
    await agent.post(f"{url}/allocate", json={})
    received, missing = (await agent.get(url))["documents"]

    async def state():
        """(pending with, SLA paused), which the list and the request must agree on. The status never moves."""
        d = await agent.get(url)
        row = next(r for r in await agent.get("/work/requests?view=my") if r["id"] == rid)
        assert d["status"]["code"] == "submitted" and row["pending_with"] == d["pending_with"]
        assert (await cust.get(portal))["waiting_on_you"] == (d["pending_with"] == "customer")
        return d["pending_with"], d["sla"]["paused"]

    async def ask(document_id=None, kind="external"):
        return (await agent.post(f"{url}/tickets", data={"kind": kind, "subject": "Question", "body": "Please check",
                                                         **({"document_id": document_id} if document_id else {})}))["id"]

    waiting, ours = ("customer", True), ("agent", False)
    await ask(kind="internal")
    assert await state() == ours                                              # not a question for the customer
    first, second = await ask(), await ask(missing["id"])
    assert await state() == waiting
    await agent.post(f"{url}/documents/{received['id']}/review", json={"state": "reviewed"})   # other work goes on
    await cust.post(f"{portal}/tickets/{first}/reply", data={"body": "Yes"})
    assert await state() == waiting                                           # the second is still open
    await cust.post(f"{portal}/documents/{missing['id']}/files", data={"document_type": missing["types"][0]["code"]},
                    files={"file": pdf("sales.pdf")})
    assert await state() == ours                                              # the file answers it
    assert next(t for t in (await agent.get(url))["tickets"] if t["id"] == second)["state"] == "pending_agent"

    await agent.post(f"{url}/tickets/{first}/reply", data={"body": "One more thing"})
    assert await state() == waiting
    await agent.post(f"{url}/tickets/{first}/close")
    assert await state() == ours

    # Moving on without the answer: the next stage decides who it waits for.
    await ask()
    await agent.post(f"{url}/documents/{missing['id']}/review", json={"state": "reviewed"})
    await agent.post(f"{url}/documents-done")
    d = await agent.get(url)
    assert d["status"]["code"] == "estimate" and d["pending_with"] == "finance" and not d["sla"]["paused"]


async def test_closing_the_last_ticket_on_a_document_ends_its_issue(login, client):
    w = await world(login, client)
    agent = w["agent"]
    cust, rid, _ = await register_and_approve(w, client)
    url = f"/work/requests/{rid}"
    await agent.post(f"{url}/allocate", json={})
    doc = (await agent.get(url))["documents"][0]["id"]

    async def review_state():
        staff, portal = await agent.get(url), await cust.get(f"/portal/requests/{rid}")
        assert staff["documents"][0]["review_state"] == portal["documents"][0]["review_state"]
        return staff["documents"][0]["review_state"]

    tickets = [(await agent.post(f"{url}/tickets", data={"kind": "external", "subject": "Not clear", "body": "Send again",
                                                         "document_id": doc}))["id"] for _ in range(2)]
    assert await review_state() == "issue"
    await agent.post(f"{url}/tickets/{tickets[0]}/close")
    assert await review_state() == "issue"                                    # the other one is still open
    await agent.post(f"{url}/tickets/{tickets[1]}/close")
    assert await review_state() == "pending"                                  # to be reviewed, not passed
