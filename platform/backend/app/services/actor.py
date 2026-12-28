"""The signed-in caller plus everything authorization needs, loaded once per request."""

import uuid
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import CustomerUser, Role, TeamMember, User, UserRole


@dataclass
class Actor:
    user: User
    signed_in: User | None = None  # who is really at the keyboard, when an administrator works as this person
    permissions: set[str] = field(default_factory=set)
    team_ids: set[uuid.UUID] = field(default_factory=set)
    lead_team_ids: set[uuid.UUID] = field(default_factory=set)
    customer_ids: set[uuid.UUID] = field(default_factory=set)

    @property
    def id(self) -> uuid.UUID:
        return self.user.id

    @property
    def name(self) -> str:
        return self.user.full_name

    @property
    def audit_label(self) -> str:
        return f"{self.name} (by {self.signed_in.full_name})" if self.signed_in else self.name

    @property
    def is_customer(self) -> bool:
        return self.user.kind == "customer"

    @property
    def is_staff(self) -> bool:
        return self.user.kind == "staff"

    def can(self, permission: str) -> bool:
        return self.is_staff and permission in self.permissions


async def load_actor(db: AsyncSession, user: User) -> Actor:
    actor = Actor(user=user)
    if user.kind == "staff":
        for perms in (await db.execute(
            select(Role.permissions).join(UserRole, UserRole.role_id == Role.id).where(UserRole.user_id == user.id)
        )).scalars():
            actor.permissions.update(perms or [])
        for team_id, is_lead in (await db.execute(
            select(TeamMember.team_id, TeamMember.is_lead).where(TeamMember.user_id == user.id)
        )).all():
            actor.team_ids.add(team_id)
            if is_lead:
                actor.lead_team_ids.add(team_id)
    else:
        actor.customer_ids = set((await db.execute(
            select(CustomerUser.customer_id).where(CustomerUser.user_id == user.id)
        )).scalars())
    return actor
