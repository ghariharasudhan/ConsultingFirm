"""End-to-end lifecycle through the HTTP API, one test per configured flow."""

from datetime import date

from tests.conftest import pdf_file

PRIYA = "priya@abc-enterprises.example"
MEENA = "meena@kumarsons.example"


async def service_id(api, code):
    return next(s["id"] for s in await api.get("/catalog/services") if s["code"] == code)


async def create_and_submit(cust, code, **extra):
    created = await cust.post("/portal/requests", json={"service_id": await service_id(cust, code), **extra})
    rid = created["id"]
    detail = await cust.get(f"/portal/requests/{rid}")
    for d in detail["documents"]:
        if d["mandatory"]:
            await cust.post(f"/portal/requests/{rid}/documents/{d['id']}/files", files=pdf_file(f"{d['name'][:20]}.pdf"))
    await cust.post(f"/portal/requests/{rid}/submit")
    return rid


async def pay_open_invoices(cust, fin, rid):
    for inv in (await cust.get(f"/portal/requests/{rid}"))["invoices"]:
        if inv["status"] == "issued":
            await cust.post(f"/portal/invoices/{inv['id']}/payments",
                            data={"amount": inv["total"], "paid_on": date.today().isoformat(), "mode": "upi",
                                  "reference": "T1"})
    for p in await fin.get("/finance/payments"):
        if p["request_id"] == rid:
            await fin.post(f"/finance/payments/{p['id']}/verify", json={})


async def complete_all_steps(staff, rid):
    for _ in range(20):
        d = await staff.get(f"/work/requests/{rid}")
        current = next((s for s in d["steps"] if s["status"] == "in_progress"), None)
        if not current:
            return
        await staff.post(f"/work/requests/{rid}/steps/{current['id']}/complete", json={"comment": "ok"})


async def test_advance_payment_flow(login):
    cust, karthik, deepa = await login(PRIYA), await login("karthik"), await login("deepa")
    rid = await create_and_submit(cust, "GST-REG")

    d = await cust.get(f"/portal/requests/{rid}")
    assert d["status"] == "Payment due" and len(d["invoices"]) == 1
    inv = d["invoices"][0]
    assert inv["cgst"] == inv["sgst"] and inv["igst"] == "0.00"  # intra-state customer

    assert rid in [r["id"] for r in await karthik.get("/work/queue")]
    await karthik.post(f"/work/requests/{rid}/allocate", json={})
    for doc in (await karthik.get(f"/work/requests/{rid}"))["documents"]:
        if doc["status"] == "received":
            await karthik.post(f"/work/requests/{rid}/documents/{doc['id']}/verify", json={})

    # First step can be done; the next is gated on the advance payment.
    steps = (await karthik.get(f"/work/requests/{rid}"))["steps"]
    await karthik.post(f"/work/requests/{rid}/steps/{steps[0]['id']}/complete", json={})
    r = await karthik.c.post(f"/api/v1/work/requests/{rid}/steps/{steps[1]['id']}/complete", json={})
    assert r.status_code == 409 and r.json()["error"]["code"] == "gate_closed"

    await pay_open_invoices(cust, deepa, rid)
    await complete_all_steps(karthik, rid)
    await karthik.post(f"/work/requests/{rid}/deliverables", data={"title": "GSTIN certificate"}, files=pdf_file("reg06.pdf"))
    await karthik.post(f"/work/requests/{rid}/deliver", json={})

    d = await cust.get(f"/portal/requests/{rid}")
    assert d["raw_status"] == "closed" and d["status"] == "Completed"
    assert len(d["deliverables"]) == 1
    assert any(e["summary"].startswith("Service delivered") for e in d["timeline"])


async def test_estimate_review_and_before_delivery_billing(login):
    meena, suresh, rahul, deepa = await login(MEENA), await login("suresh"), await login("rahul"), await login("deepa")
    rid = await create_and_submit(meena, "TAX-AUDIT", financial_year="2025-26")
    assert (await meena.get(f"/portal/requests/{rid}"))["status"] == "Received – assigning an expert"

    await rahul.post(f"/work/requests/{rid}/allocate", json={})
    est = await deepa.post(f"/work/requests/{rid}/estimates", json={"amount": "50000", "discount": "5000"})
    d = await meena.get(f"/portal/requests/{rid}")
    assert d["status"] == "Estimate ready for approval"
    assert d["estimates"][0]["total"] == "53100.00"  # (50000-5000) * 1.18
    await meena.post(f"/portal/requests/{rid}/estimates/{est['id']}/approve")

    await complete_all_steps(rahul, rid)
    assert (await meena.get(f"/portal/requests/{rid}"))["invoices"] == []  # invoice waits for review
    await rahul.post(f"/work/requests/{rid}/submit-review", json={"comment": "done"})

    # The preparer may not approve their own work even though they are a reviewer.
    r = await rahul.c.post(f"/api/v1/work/requests/{rid}/review/approve", json={})
    assert r.status_code == 403 and r.json()["error"]["code"] == "segregation_of_duties"
    await suresh.post(f"/work/requests/{rid}/review/approve", json={"comment": "fine"})

    invs = (await meena.get(f"/portal/requests/{rid}"))["invoices"]
    assert len(invs) == 1 and invs[0]["igst"] != "0.00"  # Karnataka customer → IGST
    await rahul.post(f"/work/requests/{rid}/deliverables", data={"title": "Form 3CD"}, files=pdf_file("3cd.pdf"))
    r = await rahul.c.post(f"/api/v1/work/requests/{rid}/deliver", json={})
    assert r.status_code == 409 and "Payment" in r.json()["error"]["message"]
    await pay_open_invoices(meena, deepa, rid)
    await rahul.post(f"/work/requests/{rid}/deliver", json={})
    assert (await meena.get(f"/portal/requests/{rid}"))["raw_status"] == "closed"


async def test_query_round_trip_pauses_sla(login):
    cust, karthik, deepa = await login(PRIYA), await login("karthik"), await login("deepa")
    rid = await create_and_submit(cust, "GST-LUT", financial_year="2026-27")
    await karthik.post(f"/work/requests/{rid}/allocate", json={})
    due_before = (await karthik.get(f"/work/requests/{rid}"))["sla"]["due_at"]
    q = await karthik.post(f"/work/requests/{rid}/queries", data={"subject": "Export turnover",
                                                                  "body": "What was last year's export turnover?"})
    d = await karthik.get(f"/work/requests/{rid}")
    assert d["sla"]["paused"] is True and d["open_queries"] == 1
    assert (await cust.get(f"/portal/requests/{rid}"))["status"] == "We have a question for you"

    await cust.post(f"/portal/requests/{rid}/queries/{q['id']}/reply", data={"body": "About ₹2.1 crore."},
                    files=[("files", ("summary.pdf", pdf_file()["file"][1], "application/pdf"))])
    d = await karthik.get(f"/work/requests/{rid}")
    assert d["sla"]["paused"] is False and d["sla"]["due_at"] >= due_before
    assert d["queries"][0]["messages"][-1]["attachments"][0]["filename"] == "summary.pdf"


async def test_rejected_document_and_extra_request(login):
    cust, karthik = await login(PRIYA), await login("karthik")
    rid = await create_and_submit(cust, "GST-REG")
    await karthik.post(f"/work/requests/{rid}/allocate", json={})
    doc = (await karthik.get(f"/work/requests/{rid}"))["documents"][0]
    r = await karthik.c.post(f"/api/v1/work/requests/{rid}/documents/{doc['id']}/reject", json={})
    assert r.status_code == 422  # a reason is required
    await karthik.post(f"/work/requests/{rid}/documents/{doc['id']}/reject", json={"note": "Blurred scan"})
    await karthik.post(f"/work/requests/{rid}/documents", json={"name": "Landlord NOC"})
    d = await cust.get(f"/portal/requests/{rid}")
    assert d["status"] == "Documents needed" and "Upload 2 documents" == d["next_action"]
    await cust.post(f"/portal/requests/{rid}/documents/{doc['id']}/files", files=pdf_file("pan-v2.pdf"))
    files = next(x for x in (await cust.get(f"/portal/requests/{rid}"))["documents"] if x["id"] == doc["id"])["files"]
    assert [f["version"] for f in files] == [2, 1] and files[0]["is_current"] and not files[1]["is_current"]


async def test_mandatory_documents_required_to_submit(login):
    cust = await login(PRIYA)
    created = await cust.post("/portal/requests", json={"service_id": await service_id(cust, "MSME")})
    r = await cust.c.post(f"/api/v1/portal/requests/{created['id']}/submit")
    assert r.status_code == 409 and r.json()["error"]["code"] == "documents_missing"
