"""Server-side authorization for service requests.

Customers: only requests of organisations they belong to.
Staff: requests of teams they belong to. Finance (and admin) can see every
request in the firm, because billing spans teams.
"""

import uuid

from sqlalchemy import Select, false, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import Forbidden, NotFound
from app.models import ServiceRequest
from app.models.enums import StaffRole
from app.services.actor import Actor


def scope_requests(stmt: Select, actor: Actor) -> Select:
    """Restrict any ServiceRequest query to what the actor may see."""
    stmt = stmt.where(ServiceRequest.firm_id == actor.firm_id)
    if actor.is_customer:
        return stmt.where(ServiceRequest.org_id.in_(actor.org_ids) if actor.org_ids else false())
    if actor.is_finance:
        return stmt
    if not actor.team_ids:
        return stmt.where(false())
    return stmt.where(or_(ServiceRequest.team_id.in_(actor.team_ids), ServiceRequest.assignee_id == actor.id))


def can_view(actor: Actor, req: ServiceRequest) -> bool:
    if req.firm_id != actor.firm_id:
        return False
    if actor.is_customer:
        return req.org_id in actor.org_ids
    return actor.is_finance or req.team_id in actor.team_ids or req.assignee_id == actor.id


async def get_request(db: AsyncSession, actor: Actor, request_id: uuid.UUID, *, for_update: bool = False) -> ServiceRequest:
    req = await db.get(ServiceRequest, request_id, with_for_update=for_update)
    # Same 404 whether it doesn't exist or isn't visible, so ids can't be probed.
    if req is None or not can_view(actor, req):
        raise NotFound("Service request not found.")
    return req


def ensure_customer_of(actor: Actor, req: ServiceRequest) -> None:
    if not actor.is_customer or req.org_id not in actor.org_ids:
        raise Forbidden("Only the customer can do this.")


def ensure_team_worker(actor: Actor, req: ServiceRequest) -> None:
    """Assignee, or a team lead of the request's team."""
    if not actor.is_staff:
        raise Forbidden("Staff only.")
    if req.assignee_id == actor.id or req.team_id in actor.lead_team_ids:
        return
    raise Forbidden("Only the assigned team member or the team lead can do this.")


def ensure_team_member(actor: Actor, req: ServiceRequest) -> None:
    if not actor.is_staff or req.team_id not in actor.team_ids:
        raise Forbidden("You are not a member of this request's team.")


def ensure_lead(actor: Actor, team_id: uuid.UUID) -> None:
    if not actor.has(StaffRole.TEAM_LEAD) or team_id not in actor.lead_team_ids:
        raise Forbidden("Only the team lead can do this.")


def ensure_reviewer(actor: Actor, req: ServiceRequest) -> None:
    if not actor.has(StaffRole.REVIEWER) or req.team_id not in actor.team_ids:
        raise Forbidden("Only a reviewer in this team can do this.")


def ensure_finance(actor: Actor) -> None:
    if not actor.is_finance:
        raise Forbidden("Finance only.")


def ensure_commercial(actor: Actor, req: ServiceRequest) -> None:
    """Estimates and invoices: finance, or the request's assignee / team lead."""
    if actor.is_finance:
        return
    ensure_team_worker(actor, req)
