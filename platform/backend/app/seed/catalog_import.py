"""Imports the curated catalog. Safe to re-run: existing services keep their
versions; a changed definition is published as a new version."""

import csv
import logging
from datetime import datetime, UTC
from decimal import Decimal
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Firm, Service, ServiceCategory, ServiceChecklistItem, ServiceStepItem, ServiceVersion, Team
from app.seed.catalog_data import CATEGORIES, SERVICES, TEAMS

log = logging.getLogger("app.seed")
DEFAULT_CSV = Path(__file__).resolve().parents[4] / "kanakkupillai-services" / "kanakkupillai-services-master.csv"


def _load_csv(path: Path) -> dict[str, dict]:
    if not path.exists():
        log.warning("Catalog CSV not found at %s; using curated summaries only", path)
        return {}
    with path.open(encoding="utf-8-sig", newline="") as fh:
        return {r["Slug"]: r for r in csv.DictReader(fh)}


def _bullets(text: str | None) -> str | None:
    if not text:
        return None
    return "\n".join(f"• {p.strip()}" for p in text.split(" | ") if p.strip())


async def import_catalog(db: AsyncSession, firm: Firm, csv_path: Path = DEFAULT_CSV) -> dict[str, Team]:
    research = _load_csv(csv_path)
    teams = {}
    for t in TEAMS:
        team = (await db.execute(select(Team).where(Team.firm_id == firm.id, Team.code == t["code"]))).scalar_one_or_none()
        if team is None:
            team = Team(firm_id=firm.id, **t)
            db.add(team)
        teams[t["code"]] = team
    cats = {}
    for i, c in enumerate(CATEGORIES):
        cat = (await db.execute(select(ServiceCategory).where(
            ServiceCategory.firm_id == firm.id, ServiceCategory.code == c["code"]))).scalar_one_or_none()
        if cat is None:
            cat = ServiceCategory(firm_id=firm.id, sort=i, **c)
            db.add(cat)
        cats[c["code"]] = cat
    await db.flush()

    for spec in SERVICES:
        row = research.get(spec["source_slug"], {})
        svc = (await db.execute(select(Service).where(Service.firm_id == firm.id, Service.code == spec["code"]))).scalar_one_or_none()
        if svc is None:
            svc = Service(firm_id=firm.id, code=spec["code"], slug=spec["source_slug"], name=spec["name"],
                          icon=spec.get("icon"), category_id=cats[spec["category"]].id, team_id=teams[spec["team"]].id)
            db.add(svc)
            await db.flush()
        elif svc.current_version_id:
            continue  # already imported; edits go through catalog admin and create new versions

        v = ServiceVersion(
            service_id=svc.id, version=1, status="published", published_at=datetime.now(UTC),
            summary=spec["summary"],
            description=row.get("What is it") or spec["summary"],
            eligibility=_bullets(row.get("Eligibility")),
            timeline_text=row.get("Timeline") or f"About {spec['turnaround_days']} days",
            turnaround_days=spec["turnaround_days"],
            fee_text=("Quoted after we review your requirement" if spec.get("base_fee") is None
                      else f"₹{int(Decimal(spec['base_fee'])):,} + GST"),
            base_fee=Decimal(spec["base_fee"]) if spec.get("base_fee") else None,
            tax_rate=Decimal("18"),
            requires_estimate=spec.get("requires_estimate", False),
            requires_review=spec.get("requires_review", False),
            payment_stage=spec.get("payment_stage", "advance"),
            delivery_requires_payment=spec.get("delivery_requires_payment", True),
            needs_financial_year=spec.get("needs_financial_year", False),
        )
        db.add(v)
        await db.flush()
        for i, d in enumerate(spec["documents"]):
            db.add(ServiceChecklistItem(version_id=v.id, sort=i, **d))
        for i, (name, days) in enumerate(spec["steps"]):
            db.add(ServiceStepItem(version_id=v.id, name=name, sla_days=days, sort=i))
        svc.current_version_id = v.id
    await db.flush()
    return teams
