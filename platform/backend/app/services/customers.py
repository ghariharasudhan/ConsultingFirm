"""Customer details kept by staff: who may see and change them, and the record of every change."""

import re
import uuid

from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.core.errors import Forbidden, InvalidInput, NotFound
from app.models import Customer, CustomerUpdate, CustomerUser, ServiceRequest, User
from app.services import audit, permissions as P
from app.services.actor import Actor

PAN_RE = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
GSTIN_RE = re.compile(r"^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]Z[0-9A-Z]$")

# How a piece of information or a document reached us.
SOURCES = {"phone": "Phone call", "whatsapp": "WhatsApp", "email": "Email", "in_person": "In person", "other": "Other"}

LABELS = {"name": "Name", "contact_name": "Contact person", "kind": "Customer type", "business_type": "Business type",
          "pan": "PAN", "gstin": "GSTIN", "email": "Contact email", "phone": "Mobile", "city": "City", "state": "State"}


def check_source(source: str) -> str:
    if source not in SOURCES:
        raise InvalidInput("Say how you got this: phone call, WhatsApp, email, in person or other.")
    return SOURCES[source]


def _sees_all(actor: Actor) -> bool:
    return any(actor.can(p) for p in (P.VIEW_ALL, P.PAYMENTS, P.REVIEW, P.APPROVE_CUSTOMERS))


def visible(actor: Actor):
    """Customers this person may see: everyone, or for an agent those with a request in one of their teams."""
    q = select(Customer)
    if _sees_all(actor):
        return q
    if not actor.can(P.WORK) or not actor.team_ids:
        return q.where(False)
    return q.where(exists().where(ServiceRequest.customer_id == Customer.id, ServiceRequest.team_id.in_(actor.team_ids)))


def can_edit(actor: Actor) -> bool:
    """Among the customers they see: agents and whoever approves customers. Finance and reviewers only read."""
    return actor.can(P.WORK) or actor.can(P.APPROVE_CUSTOMERS)


async def load(db: AsyncSession, actor: Actor, customer_id: uuid.UUID, *, edit: bool = False) -> Customer:
    q = visible(actor).where(Customer.id == customer_id)
    c = (await db.execute(q.with_for_update() if edit else q)).scalar_one_or_none()
    if c is None:
        raise NotFound("Customer not found.")
    if edit and not can_edit(actor):
        raise Forbidden("You can view customers but not change them.")
    return c


async def portal_user(db: AsyncSession, c: Customer) -> User | None:
    return (await db.execute(select(User).join(CustomerUser, CustomerUser.user_id == User.id)
                             .where(CustomerUser.customer_id == c.id).order_by(User.created_at))).scalars().first()


async def update(db: AsyncSession, actor: Actor, c: Customer, values: dict, source: str, note: str | None) -> None:
    """Change details and/or add a note. The sign-in email is not touched: only the customer can prove it is theirs."""
    how = check_source(source)
    user = await portal_user(db, c)
    new = {k: (v or "").strip() or None for k, v in values.items()}
    if new:
        for k in ("pan", "gstin"):
            new[k] = new[k].upper() if new[k] else None
        if new["pan"] and not PAN_RE.match(new["pan"]):
            raise InvalidInput("Check the PAN: it should look like ABCDE1234F.")
        if new["gstin"] and not GSTIN_RE.match(new["gstin"]):
            raise InvalidInput("Check the GSTIN: it should have 15 characters, like 33ABCDE1234F1Z5.")
        if new["kind"] == "individual":
            new["contact_name"], new["business_type"] = new["name"], None
        elif new["kind"] != "business":
            new["business_type"] = None
        new["contact_name"] = new["contact_name"] or (user.full_name if user else None)
    changes = []
    for k, v in new.items():
        if k == "contact_name":
            if user is None:
                continue
            old = user.full_name
        else:
            old = getattr(c, k)
        if old != v:
            changes.append({"label": LABELS[k], "from": old, "to": v})
            if k == "contact_name":
                user.full_name = v
            else:
                setattr(c, k, v)
                if k == "phone" and user:
                    user.phone = v
    note = (note or "").strip() or None
    if not changes and not note:
        raise InvalidInput("Nothing has changed. Change a detail or write a note.")
    db.add(CustomerUpdate(customer_id=c.id, source=source, note=note, changes=changes, by_id=actor.id,
                          by_label=actor.audit_label[:200], created_at=utcnow()))
    what = ", ".join(x["label"] for x in changes) or "note added"
    audit.record(db, actor, "customer", f"Customer {c.number}: {what} ({how})")
