from tests.conftest import pdf
from tests.helpers import register_and_approve, world


async def _at_estimate(w, client):
    cust, rid, _ = await register_and_approve(w, client)
    url = f"/work/requests/{rid}"
    await w["agent"].post(f"{url}/allocate", json={})
    doc = (await w["agent"].get(url))["documents"][0]
    await w["agent"].post(f"{url}/documents/{doc['id']}/review", json={"state": "reviewed"})
    await w["agent"].post(f"{url}/documents-done")
    return cust, url


async def test_finance_records_what_the_customer_said_outside_the_portal(login, client):
    w = await world(login, client)
    fin = w["finance"]
    cust, url = await _at_estimate(w, client)
    await fin.post(f"{url}/estimate/approved", json={"source": "phone"}, expect=409)          # nothing sent yet
    await fin.post(f"{url}/payments/request", json={"amount": "12000"})
    await w["agent"].post(f"{url}/estimate/approved", json={"source": "phone"}, expect=403)
    await fin.post(f"{url}/estimate/approved", json={"source": "pigeon"}, expect=422)
    await fin.post(f"{url}/estimate/approved", json={"source": "whatsapp"})
    r = await fin.get(url)
    assert r["status"]["code"] == "advance"
    assert any("told us by WhatsApp" in e["summary"] for e in r["history"])

    paid = {"mode": "upi", "reference": "UPI 77", "paid_on": "2026-12-01", "source": "phone"}
    await fin.post(f"{url}/payments/record", data=paid, expect=409)                           # nothing requested yet
    await fin.post(f"{url}/payments/request", json={"amount": "6000"})
    await w["agent"].post(f"{url}/payments/record", data=paid, expect=403)
    await fin.post(f"{url}/payments/record", data=paid, files={"proof": pdf("upi.pdf")})
    r = await fin.get(url)
    assert r["status"]["code"] == "in_progress"
    p = r["payments"][-1]
    assert p["state"] == "confirmed" and p["reference"] == "UPI 77" and p["proof_file_id"]
