from io import BytesIO

from openpyxl import load_workbook

from tests.conftest import ADMIN_EMAIL
from tests.helpers import register_and_approve, world

BODY = {"title": "Staff & teams", "columns": [{"header": "Name"}, {"header": "Fee", "money": True}],
        "rows": [["=HYPERLINK(1)", 1250.5], ["Bad\u0001char", None]]}


async def test_export_writes_the_rows_as_given(login):
    admin = await login(ADMIN_EMAIL)
    res = await admin.post("/exports/xlsx", json=BODY)
    assert 'filename="staff-teams.xlsx"' in res.headers["content-disposition"]
    ws = load_workbook(BytesIO(res.content)).active
    assert [c.value for c in ws[3]] == ["Name", "Fee"]
    # Record text is never run as a formula, and control characters don't break the file.
    assert (ws["A4"].value, ws["A4"].data_type) == ("=HYPERLINK(1)", "s")
    assert (ws["B4"].value, ws["B4"].number_format) == (1250.5, "#,##0.00")
    assert ws["A5"].value == "Badchar"


async def test_export_rejects_uneven_rows(login):
    admin = await login(ADMIN_EMAIL)
    await admin.post("/exports/xlsx", expect=422, json={**BODY, "rows": [["only one"]]})


async def test_export_is_for_staff(login, client):
    anon = await client()
    await anon.post("/exports/xlsx", expect=401, json=BODY)
    customer, _, _ = await register_and_approve(await world(login, client), client)
    await customer.post("/exports/xlsx", expect=403, json=BODY)
