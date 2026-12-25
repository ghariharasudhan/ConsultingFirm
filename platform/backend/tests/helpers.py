"""Builds the data an admin would enter by hand: teams, roles, staff and a service."""

import uuid

from tests.conftest import ADMIN_EMAIL, PASSWORD, form, pdf, token_of


async def staff_user(admin, anon_factory, name, email, role_ids, teams):
    out = await admin.post("/admin/users", json={"full_name": name, "email": email, "role_ids": role_ids, "teams": teams})
    api = await anon_factory()
    await api.post("/auth/set-password", json={"token": token_of(out["dev_link"]), "password": PASSWORD})
    return api


async def world(login, client, *, review=True, final=True, estimate=True):
    """A team with an agent (lead) and a second member, Finance, a reviewer, an approver and one service."""
    tag = uuid.uuid4().hex[:6]
    admin = await login(ADMIN_EMAIL)
    team = (await admin.post("/admin/teams", json={"name": f"GST team {tag}"}))["id"]
    other_team = (await admin.post("/admin/teams", json={"name": f"Audit team {tag}"}))["id"]
    role = lambda n, p: admin.post("/admin/roles", json={"name": f"{n} {tag}", "permissions": p})  # noqa: E731
    agent_r = (await role("Agent", ["work"]))["id"]
    fin_r = (await role("Finance", ["payments"]))["id"]
    rev_r = (await role("Reviewer", ["review"]))["id"]
    appr_r = (await role("Approver", ["approve_customers"]))["id"]
    w = {"tag": tag, "admin": admin, "team": team}
    w["agent"] = await staff_user(admin, client, "Lakshmi", f"lakshmi.{tag}@firm.example.com", [agent_r],
                                  [{"team_id": team, "is_lead": True}])
    w["agent2"] = await staff_user(admin, client, "Divya", f"divya.{tag}@firm.example.com", [agent_r], [{"team_id": team}])
    w["outsider"] = await staff_user(admin, client, "Vignesh", f"vignesh.{tag}@firm.example.com", [agent_r],
                                     [{"team_id": other_team}])
    w["finance"] = await staff_user(admin, client, "Priya", f"priya.{tag}@firm.example.com", [fin_r], [])
    w["reviewer"] = await staff_user(admin, client, "Ramesh", f"ramesh.{tag}@firm.example.com", [rev_r], [])
    w["approver"] = await staff_user(admin, client, "Anita", f"anita.{tag}@firm.example.com", [appr_r], [])
    cat = (await admin.post("/admin/categories", json={"name": f"GST {tag}"}))["id"]
    svc = await admin.post("/admin/services", json={
        "name": f"GST Annual Return {tag}", "category_id": cat, "team_id": team, "summary": "GSTR-9 and 9C",
        "turnaround_days": 10, "deployed": True, "uses_estimate": estimate, "uses_advance": estimate, "uses_review": review, "uses_final": final,
        "fields": [{"label": "Financial year", "kind": "choice", "options": ["2025-26", "2024-25"], "required": True}],
        "documents": [
            {"name": "Audited financial statements", "types": ["FINANCIAL_STATEMENTS", "AUDIT_REPORT"],
             "explanation": "For the year of the return"},
            {"name": "Sales register", "types": ["SALES_PURCHASE_REGISTER"], "required": False}],
        "steps": [{"name": "Reconcile books", "checklist": ["GSTR-2B downloaded", "Differences explained"]},
                  {"name": "File annual return", "checklist": []}],
    })
    w["service_id"] = svc["id"]
    detail = await admin.get(f"/admin/services/{svc['id']}")
    w["slug"], w["field_id"] = detail["slug"], detail["fields"][0]["id"]
    return w


async def register_and_approve(w, client, email=None):
    """A new customer registers with a document; the approver approves; the customer sets a password."""
    email = email or f"meena.{uuid.uuid4().hex[:6]}@cust.example.com"
    anon = await client()
    reg = await anon.post("/public/registrations", data={**form({
        "full_name": "Meena Kumar", "email": email, "phone": "9876543210", "customer_kind": "business",
        "business_name": "Meena Traders", "pan": "ABCDE1234F", "service_id": w["service_id"],
        "answers": [{"field_id": w["field_id"], "value": "2025-26"}], "accept_terms": True}),
        "file_docs": ["Audited financial statements"], "file_types": ["FINANCIAL_STATEMENTS"]}, files=[("files", pdf("FS.pdf"))])
    regs = await w["approver"].get("/work/registrations")
    reg_id = next(r["id"] for r in regs["items"] if r["number"] == reg["number"])
    out = await w["approver"].post(f"/work/registrations/{reg_id}/approve")
    cust = await client()
    info = await cust.get(f"/auth/password-link?token={token_of(out['dev_link'])}")
    assert info["email"] == email and info["customer_number"].startswith("CUST-")
    await cust.post("/auth/set-password", json={"token": token_of(out["dev_link"]), "password": PASSWORD})
    return cust, out["request_id"], email
