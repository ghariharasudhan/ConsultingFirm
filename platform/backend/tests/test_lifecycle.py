"""The whole flow, through the API only: registration, approval, documents, estimate payment,
work items, partial review, tickets, delivery and final payment."""

from tests.conftest import form, pdf
from tests.helpers import register_and_approve, world


async def status_of(api, rid):
    return (await api.get(f"/work/requests/{rid}"))["status"]["code"]


async def pay(w, cust, rid, amount="21240"):
    await w["finance"].post(f"/work/requests/{rid}/payments/request", json={"amount": amount, "note": "In advance"})
    assert (await w["agent"].get(f"/work/requests/{rid}"))["pending_with"] == "customer"
    await cust.post(f"/portal/requests/{rid}/payments/report",
                    data={"mode": "bank_transfer", "reference": "UTR 4521", "paid_on": "2026-12-01"})
    assert (await w["agent"].get(f"/work/requests/{rid}"))["pending_with"] == "finance"
    await w["finance"].post(f"/work/requests/{rid}/payments/confirm")


async def test_full_lifecycle(login, client):
    w = await world(login, client)
    agent, reviewer = w["agent"], w["reviewer"]
    cust, rid, _ = await register_and_approve(w, client)

    # The request is Submitted in the service team's queue, with the registration's document on it.
    d = await agent.get(f"/work/requests/{rid}")
    assert d["status"]["code"] == "submitted" and d["assignee"] is None and d["sla"]["state"] == "on_track"
    fs = next(x for x in d["documents"] if x["name"] == "Audited financial statements")
    assert [f["filename"] for f in fs["files"]] == ["FS.pdf"]
    assert fs["files"][0]["document_type"] == "Financial statements (balance sheet, P&L)"
    assert fs["explanation"] and [t["code"] for t in fs["types"]] == ["FINANCIAL_STATEMENTS", "AUDIT_REPORT"]
    assert any(r["id"] == rid for r in await agent.get("/work/requests?view=team"))

    # Agent: allocate, review documents, move on to Estimate Approval.
    await agent.post(f"/work/requests/{rid}/allocate", json={})
    await agent.post(f"/work/requests/{rid}/documents-done", expect=409)
    for doc in d["documents"]:
        await agent.post(f"/work/requests/{rid}/documents/{doc['id']}/review", json={"state": "reviewed"},
                         expect=None if doc["files"] else 409)
    await agent.post(f"/work/requests/{rid}/documents-done")
    assert await status_of(agent, rid) == "estimate"
    assert (await cust.get(f"/portal/requests/{rid}"))["status"]["label"] == "Estimate waiting for your approval"

    # Estimate Approval: the customer accepts the amount without paying; the advance is a separate step.
    await cust.post(f"/portal/requests/{rid}/estimate/approve", expect=409)
    await w["finance"].post(f"/work/requests/{rid}/payments/request", json={"amount": "21240"})
    await cust.post(f"/portal/requests/{rid}/payments/report", expect=409,
                    data={"mode": "upi", "reference": "X1", "paid_on": "2026-12-01"})
    await cust.post(f"/portal/requests/{rid}/estimate/approve")
    assert await status_of(agent, rid) == "advance"
    await pay(w, cust, rid)
    assert await status_of(agent, rid) == "in_progress"

    # Work items: the checklist gates completion.
    d = await agent.get(f"/work/requests/{rid}")
    w1, w2 = d["work_items"]
    await agent.post(f"/work/requests/{rid}/work-items/{w1['id']}/complete", expect=409)
    await agent.patch(f"/work/requests/{rid}/work-items/{w1['id']}", json={"checklist": [True, True], "remarks": "Done"})
    await agent.post(f"/work/requests/{rid}/work-items/{w1['id']}/files", data={"doc_type": "Working paper"},
                     files={"file": pdf("reco.pdf")})
    await agent.post(f"/work/requests/{rid}/work-items/{w1['id']}/complete")
    await agent.post(f"/work/requests/{rid}/work-items/{w2['id']}/files", data={"doc_type": "Final document"},
                     files={"file": pdf("GSTR-9 final.pdf")})
    await agent.post(f"/work/requests/{rid}/work-items/{w2['id']}/complete")

    assert any("Ramesh" in n for n in (await agent.get(f"/work/requests/{rid}"))["reviewers"])

    # Partial review: send both, approve one, ask for changes on the other.
    await agent.post(f"/work/requests/{rid}/review/send", json={"item_ids": [w1["id"], w2["id"]]})
    assert await status_of(agent, rid) == "review"
    await agent.post(f"/work/requests/{rid}/work-items/{w1['id']}/decision", json={"approve": True}, expect=403)
    await reviewer.post(f"/work/requests/{rid}/work-items/{w1['id']}/decision", json={"approve": True})
    out = await reviewer.post(f"/work/requests/{rid}/work-items/{w2['id']}/decision",
                              json={"approve": False, "comment": "Table 7 is wrong"})
    await reviewer.post(f"/work/requests/{rid}/review/finish")
    d = await agent.get(f"/work/requests/{rid}")
    assert d["status"]["code"] == "in_progress"
    assert [i["state"] for i in d["work_items"]] == ["approved", "changes"]
    t = next(t for t in d["tickets"] if t["id"] == out["ticket_id"])
    assert t["kind"] == "internal" and t["state"] == "pending_agent"
    # The customer never sees internal tickets.
    assert all("Table 7" not in str(x) for x in (await cust.get(f"/portal/requests/{rid}"))["tickets"])

    await agent.post(f"/work/requests/{rid}/deliver", json={"file_ids": [], "message": "x"}, expect=409)
    await agent.post(f"/work/requests/{rid}/tickets/{t['id']}/reply", data={"body": "Fixed"})
    await agent.post(f"/work/requests/{rid}/tickets/{t['id']}/close")
    await agent.post(f"/work/requests/{rid}/work-items/{w2['id']}/complete")
    await agent.post(f"/work/requests/{rid}/review/send", json={"item_ids": [w2["id"]]})
    await reviewer.post(f"/work/requests/{rid}/work-items/{w2['id']}/decision", json={"approve": True})
    await reviewer.post(f"/work/requests/{rid}/review/finish")

    # Delivery: pick the files the customer gets.
    d = await agent.get(f"/work/requests/{rid}")
    final = next(f for i in d["work_items"] for f in i["files"] if f["doc_type"] == "Final document")
    internal = next(f for i in d["work_items"] for f in i["files"] if f["doc_type"] == "Working paper")
    await agent.post(f"/work/requests/{rid}/deliver", json={"file_ids": [final["link_id"]], "message": "Filed."})
    assert await status_of(agent, rid) == "final_payment"
    c = await cust.get(f"/portal/requests/{rid}")
    assert [f["filename"] for f in c["deliverables"]] == ["GSTR-9 final.pdf"]
    assert (await cust.c.get(f"/api/v1/files/{final['id']}")).status_code == 200
    assert (await cust.c.get(f"/api/v1/files/{internal['id']}")).status_code == 404

    await pay(w, cust, rid, "5000")
    d = await agent.get(f"/work/requests/{rid}")
    assert d["status"]["code"] == "completed" and d["sla"]["stopped"]
    assert len(await cust.get("/portal/payments")) == 2


async def test_ticket_waiting_for_customer_pauses_and_resumes(login, client):
    w = await world(login, client, review=False, final=False, estimate=False)
    agent = w["agent"]
    cust, rid, _ = await register_and_approve(w, client)
    await agent.post(f"/work/requests/{rid}/allocate", json={})
    for doc in [x for x in (await agent.get(f"/work/requests/{rid}"))["documents"] if x["files"]]:
        await agent.post(f"/work/requests/{rid}/documents/{doc['id']}/review", json={"state": "reviewed"})
    await agent.post(f"/work/requests/{rid}/documents-done")
    assert await status_of(agent, rid) == "in_progress"  # no estimate, no advance

    t = await agent.post(f"/work/requests/{rid}/tickets", data={
        "kind": "external", "subject": "October register missing", "body": "Please upload October.", "wait": "true"})
    d = await agent.get(f"/work/requests/{rid}")
    assert d["status"]["code"] == "client_inputs" and d["pending_with"] == "customer" and d["sla"]["paused"]
    c = await cust.get(f"/portal/requests/{rid}")
    assert c["waiting_on_you"] and c["tickets"][0]["needs_reply"]
    assert "Lakshmi" not in str(c)  # staff names stay internal
    await cust.post(f"/portal/requests/{rid}/tickets/{t['id']}/reply", data={"body": "Uploaded"},
                    files={"file": pdf("Oct.pdf")})
    d = await agent.get(f"/work/requests/{rid}")
    assert d["status"]["code"] == "in_progress" and not d["sla"]["paused"]

    # Agent statuses can be picked by hand, and back.
    await agent.post(f"/work/requests/{rid}/status", json={"code": "third_party"})
    assert (await agent.get(f"/work/requests/{rid}"))["pending_with"] == "third_party"
    await agent.post(f"/work/requests/{rid}/status", json={"code": "in_progress"})

    # No review: complete work items are enough to deliver; no final payment -> Completed.
    for item in (await agent.get(f"/work/requests/{rid}"))["work_items"]:
        await agent.patch(f"/work/requests/{rid}/work-items/{item['id']}", json={"checklist": [True] * len(item["checklist"])})
        await agent.post(f"/work/requests/{rid}/work-items/{item['id']}/files", data={"doc_type": "Acknowledgement"},
                         files={"file": pdf(f"{item['name']}.pdf")})
        await agent.post(f"/work/requests/{rid}/work-items/{item['id']}/complete")
    files = [f["link_id"] for i in (await agent.get(f"/work/requests/{rid}"))["work_items"] for f in i["files"]]
    await agent.post(f"/work/requests/{rid}/deliver", json={"file_ids": files, "message": ""})
    assert await status_of(agent, rid) == "completed"


async def test_existing_customer_requests_without_registering(login, client):
    w = await world(login, client)
    cust, _, email = await register_and_approve(w, client)
    out = await cust.post("/portal/requests", data={**form({
        "service_id": w["service_id"], "answers": [{"field_id": w["field_id"], "value": "2024-25"}]}),
        "file_docs": ["Sales register"], "file_types": ["SALES_PURCHASE_REGISTER"]}, files=[("files", pdf("sales.pdf"))])
    assert out["number"].startswith("SR-")
    assert len(await cust.get("/portal/requests")) == 2
    # Registering again with the same email is refused: they sign in instead.
    anon = await client()
    r = await anon.post("/public/registrations", expect=409, data=form({
        "full_name": "Meena", "email": email.upper(), "phone": "9876543210", "customer_kind": "individual",
        "service_id": w["service_id"], "answers": [{"field_id": w["field_id"], "value": "2025-26"}], "accept_terms": True}))
    assert r["error"]["code"] == "email_taken"


async def test_rejected_registration_creates_nothing(login, client):
    w = await world(login, client)
    anon = await client()
    reg = await anon.post("/public/registrations", data=form({
        "full_name": "Ravi", "email": "ravi@cust.example.com", "phone": "9876543210", "customer_kind": "individual",
        "service_id": w["service_id"], "answers": [{"field_id": w["field_id"], "value": "2025-26"}], "accept_terms": True}))
    again = await anon.post("/public/registrations", expect=409, data=form({
        "full_name": "Ravi", "email": "ravi@cust.example.com", "phone": "9876543210", "customer_kind": "individual",
        "service_id": w["service_id"], "answers": [{"field_id": w["field_id"], "value": "2025-26"}], "accept_terms": True}))
    assert again["error"]["code"] == "registration_pending"
    items = (await w["approver"].get("/work/registrations"))["items"]
    reg_id = next(r["id"] for r in items if r["number"] == reg["number"])
    await w["approver"].post(f"/work/registrations/{reg_id}/reject", json={"reason": "PAN does not match"})
    d = await w["approver"].get(f"/work/registrations/{reg_id}")
    assert d["state"] == "rejected" and d["request"] is None
    await w["approver"].post(f"/work/registrations/{reg_id}/approve", expect=409)


async def test_the_last_work_is_not_sent_for_review_without_a_file(login, client):
    """Approved items are locked, so approving everything with no file would leave nothing to deliver."""
    w = await world(login, client, estimate=False)
    agent = w["agent"]
    _, rid, _ = await register_and_approve(w, client)
    url = f"/work/requests/{rid}"
    await agent.post(f"{url}/allocate", json={})
    for doc in [x for x in (await agent.get(url))["documents"] if x["files"]]:
        await agent.post(f"{url}/documents/{doc['id']}/review", json={"state": "reviewed"})
    await agent.post(f"{url}/documents-done")
    one, two = (await agent.get(url))["work_items"]
    await agent.patch(f"{url}/work-items/{one['id']}", json={"checklist": [True, True]})
    for i in (one, two):
        await agent.post(f"{url}/work-items/{i['id']}/complete")
    r = await agent.post(f"{url}/review/send", json={"item_ids": [one["id"], two["id"]]}, expect=409)
    assert r["error"]["code"] == "no_files"
    await agent.post(f"{url}/review/send", json={"item_ids": [one["id"]]})    # a part can go: the rest can still add it
    assert await status_of(agent, rid) == "review"
