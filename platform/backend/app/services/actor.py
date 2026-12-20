"""The authenticated caller plus everything authorization needs, loaded once per request."""

import uuid
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import OrgMember, TeamMember, User, UserRole
from app.models.enums import StaffRole, UserKind


@dataclass
class Actor:
    user: User
    roles: set[str] = field(default_factory=set)
    team_ids: set[uuid.UUID] = field(default_factory=set)
    lead_team_ids: set[uuid.UUID] = field(default_factory=set)
    org_ids: set[uuid.UUID] = field(default_factory=set)
    admin_org_ids: set[uuid.UUID] = field(default_factory=set)

    @property
    def id(self) -> uuid.UUID:
        return self.user.id

    @property
    def firm_id(self) -> uuid.UUID:
        return self.user.firm_id

    @property
    def is_customer(self) -> bool:
        return self.user.kind == UserKind.CUSTOMER

    @property
    def is_staff(self) -> bool:
        return self.user.kind == UserKind.STAFF

    def has(self, *roles: StaffRole) -> bool:
        return self.is_staff and bool(self.roles & {r.value for r in roles})

    @property
    def is_finance(self) -> bool:
        return self.has(StaffRole.FINANCE, StaffRole.ADMIN)


async def load_actor(db: AsyncSession, user: User) -> Actor:
    actor = Actor(user=user)
    if user.kind == UserKind.STAFF:
        actor.roles = set((await db.execute(select(UserRole.role).where(UserRole.user_id == user.id))).scalars())
        for team_id, is_lead in (await db.execute(
            select(TeamMember.team_id, TeamMember.is_lead).where(TeamMember.user_id == user.id)
        )).all():
            actor.team_ids.add(team_id)
            if is_lead:
                actor.lead_team_ids.add(team_id)
    else:
        for org_id, is_admin in (await db.execute(
            select(OrgMember.org_id, OrgMember.is_admin).where(OrgMember.user_id == user.id)
        )).all():
            actor.org_ids.add(org_id)
            if is_admin:
                actor.admin_org_ids.add(org_id)
    return actor
