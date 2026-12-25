"""Load the service catalog from catalog_data.json: document types, teams, categories and services.

    python -m app.seed.catalog [--refresh]

This is metadata, not sample data: no users, customers or requests are created.
Running it again is safe. Rows that already exist (matched by code, name or slug) are left as
they are, so edits made in the admin screens are kept. --refresh overwrites the services that
are in the file with the file's version (their deployed flag is kept).

NOTE: the texts, timelines and fees are a starting point. Review a service in the firm's own
voice, and set the firm's own fees, before switching it to deployed.
"""

import argparse
import asyncio
import json
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import AsyncSessionLocal
from app.models import (
    DocumentType, Service, ServiceCategory, ServiceDocument, ServiceDocumentType, ServiceFee, ServiceField, ServiceNote,
    ServiceStep, Team,
)

DATA_FILE = Path(__file__).with_name("catalog_data.json")

TEAMS = [
    ("GST", "GST Team", "GST registration, returns, annual returns and notices"),
    ("TAX", "Tax & Audit Team", "Income tax, TDS, tax audit and accounting"),
    ("CORP", "Registrations & Compliance Team", "Company, LLP, MSME and trademark registrations; ROC compliance"),
]


def catalog_data() -> dict:
    return json.loads(DATA_FILE.read_text(encoding="utf-8"))


async def _fill(db: AsyncSession, svc: Service, spec: dict, types: dict[str, DocumentType]) -> None:
    """Write the service's own rows (documents, steps, fees, ...), replacing any it has."""
    for model in (ServiceField, ServiceDocument, ServiceStep, ServiceFee, ServiceNote):
        await db.execute(delete(model).where(model.service_id == svc.id))
    for n, f in enumerate(spec["fields"]):
        db.add(ServiceField(service_id=svc.id, sort=n, **f))
    docs = [ServiceDocument(service_id=svc.id, name=d["name"], explanation=d["explanation"], required=d["required"], sort=n)
            for n, d in enumerate(spec["documents"])]
    db.add_all(docs)
    await db.flush()
    for doc, d in zip(docs, spec["documents"], strict=True):
        db.add_all(ServiceDocumentType(service_document_id=doc.id, document_type_id=types[code].id, sort=n)
                   for n, code in enumerate(d["types"]))
    db.add_all(ServiceStep(service_id=svc.id, name=s, checklist=[], sort=n) for n, s in enumerate(spec["steps"]))
    db.add_all(ServiceFee(service_id=svc.id, sort=n, **f) for n, f in enumerate(spec["fees"]))
    for kind, key in (("eligibility", "eligibility"), ("deadline", "deadlines"), ("detail", "details")):
        db.add_all(ServiceNote(service_id=svc.id, kind=kind, text=t, sort=n) for n, t in enumerate(spec[key]))


async def load_catalog(db: AsyncSession, *, refresh: bool = False) -> dict[str, int]:
    """Adds whatever is missing; returns how many of each were added (or refreshed)."""
    data = catalog_data()
    added = {"document_types": 0, "teams": 0, "categories": 0, "services": 0, "refreshed": 0}

    types = {t.code: t for t in (await db.execute(select(DocumentType))).scalars()}
    for i, t in enumerate(data["document_types"]):
        if t["code"] not in types:
            types[t["code"]] = DocumentType(code=t["code"], name=t["name"], sort=(i + 1) * 10)
            db.add(types[t["code"]])
            added["document_types"] += 1

    by_name = {t.name: t for t in (await db.execute(select(Team))).scalars()}
    teams: dict[str, Team] = {}
    for code, name, description in TEAMS:
        if name not in by_name:
            by_name[name] = Team(name=name, description=description)
            db.add(by_name[name])
            added["teams"] += 1
        teams[code] = by_name[name]
    await db.flush()

    cats = {c.name: c for c in (await db.execute(select(ServiceCategory))).scalars()}
    for i, name in enumerate(data["categories"]):
        if name not in cats:
            codes = {s["team"] for s in data["services"] if s["category"] == name}
            cats[name] = ServiceCategory(name=name, sort=(i + 1) * 10, team_id=teams[codes.pop()].id if len(codes) == 1 else None)
            db.add(cats[name])
            added["categories"] += 1
    await db.flush()

    existing = {s.slug: s for s in (await db.execute(select(Service))).scalars()}
    for i, spec in enumerate(data["services"]):
        svc = existing.get(spec["slug"])
        if svc is not None and not refresh:
            continue
        if svc is None:
            # Like the deployed flag, the team is the admin's to change, so a refresh keeps it.
            svc = Service(slug=spec["slug"], deployed=spec["deployed"],
                          team_id=cats[spec["category"]].team_id or teams[spec["team"]].id)
            db.add(svc)
            added["services"] += 1
        else:
            added["refreshed"] += 1
        uses, timeline = spec["uses"], spec["timeline"]
        svc.name, svc.summary, svc.description = spec["name"], spec["summary"], spec["description"]
        svc.category_id, svc.sort = cats[spec["category"]].id, (i + 1) * 10
        svc.timeline_min_days, svc.timeline_max_days = timeline["min_days"], timeline["max_days"]
        svc.timeline_working_days, svc.timeline_condition = timeline["working_days"], timeline["condition"]
        svc.turnaround_days = spec["sla_days"]
        svc.uses_estimate = "estimate" in uses
        svc.uses_advance = "advance" in uses
        svc.uses_review, svc.uses_pre_delivery, svc.uses_final = "review" in uses, "pre_delivery" in uses, "final" in uses
        await db.flush()
        await _fill(db, svc, spec, types)
    await db.flush()
    return added


def summary_line(added: dict[str, int]) -> str:
    return ("Catalog: {document_types} document types, {teams} teams, {categories} categories and {services} services added; "
            "{refreshed} services refreshed.").format(**added)


async def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--refresh", action="store_true", help="overwrite services that are in the file with the file's version")
    args = ap.parse_args()
    async with AsyncSessionLocal() as db:
        added = await load_catalog(db, refresh=args.refresh)
        await db.commit()
    print(summary_line(added))


if __name__ == "__main__":
    asyncio.run(main())
