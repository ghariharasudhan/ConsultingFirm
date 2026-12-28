"""My work is one list for every role, and the menu shows how many are in it."""

from tests.helpers import register_and_approve, world


async def _mine(api, rid):
    rows = await api.get("/work/requests?view=my")
    assert (await api.get("/work/counts"))["my"] == len(rows)
    return rid in {r["id"] for r in rows}


async def test_my_work_follows_the_stage(client, login):
    w = await world(login, client)
    _, rid, _ = await register_and_approve(w, client)
    url = f"/work/requests/{rid}"
    agent = w["agent"]
    assert await _mine(agent, rid) and not await _mine(w["finance"], rid) and not await _mine(w["reviewer"], rid)
    assert (await agent.get("/work/counts"))["team"] == 1 and (await w["finance"].get("/work/counts"))["team"] == 0

    await agent.post(f"{url}/allocate", json={})
    for d in (await agent.get(url))["documents"]:
        if d["files"]:
            await agent.post(f"{url}/documents/{d['id']}/review", json={"state": "reviewed"})
    await agent.post(f"{url}/documents-done")
    assert await _mine(w["finance"], rid) and await _mine(agent, rid)          # Estimate Approval
    assert not await _mine(w["reviewer"], rid) and not await _mine(w["agent2"], rid)
    await w["finance"].get("/work/requests?view=all", expect=403)
    await w["finance"].get("/work/requests?view=finance", expect=422)

    await w["finance"].post(f"{url}/payments/request", json={"amount": "1000"})
    await w["finance"].post(f"{url}/estimate/approved", json={"source": "phone"})
    await w["finance"].post(f"{url}/payments/request", json={"amount": "500"})
    await w["finance"].post(f"{url}/payments/record", data={"mode": "upi", "reference": "U1", "paid_on": "2026-12-01", "source": "phone"})
    assert not await _mine(w["finance"], rid)                                   # Work In Progress

    items = (await agent.get(url))["work_items"]
    first = items[0]
    await agent.patch(f"{url}/work-items/{first['id']}", json={"checklist": [True] * len(first["checklist"])})
    await agent.post(f"{url}/work-items/{first['id']}/complete")
    await agent.post(f"{url}/review/send", json={"item_ids": [first["id"]]})
    assert await _mine(w["reviewer"], rid) and not await _mine(w["finance"], rid)
