"""Admin data entry: teams, roles, staff users, the service catalog and the status master."""

import re
import uuid
from decimal import Decimal

from fastapi import APIRouter, BackgroundTasks, Depends
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import staff, staff_with
from app.api.v1.endpoints.catalog import service_detail, timeline_out
from app.core.config import settings
from app.core.db import get_db
from app.core.errors import DomainError, InvalidInput, NotFound
from app.models import (
    DocumentType, Role, Service, ServiceCategory, ServiceDocument, ServiceDocumentType, ServiceFee, ServiceField, ServiceNote,
    ServiceRequest, ServiceStep, Status, Team, TeamMember, User, UserRole,
)
from app.services import accounts, audit, doctypes, permissions as P
from app.services import statuses as S
from app.services.actor import Actor

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(staff)])
users_admin = staff_with(P.MANAGE_USERS)
catalog_admin = staff_with(P.MANAGE_CATALOG)
status_admin = staff_with(P.MANAGE_STATUSES)


def _dev_link(link: str) -> dict:
    return {"dev_link": link} if settings.is_dev and settings.email_is_logged else {}


# ---------------------------------------------------------------- lookups any staff member may read

@router.get("/teams")
async def list_teams(db: AsyncSession = Depends(get_db)):
    counts = dict((await db.execute(select(TeamMember.team_id, func.count()).group_by(TeamMember.team_id))).all())
    categories: dict[uuid.UUID, list[str]] = {}
    for c in (await db.execute(select(ServiceCategory).where(ServiceCategory.team_id.is_not(None))
                               .order_by(ServiceCategory.sort, ServiceCategory.name))).scalars():
        categories.setdefault(c.team_id, []).append(c.name)
    return [{"id": t.id, "name": t.name, "description": t.description, "is_active": t.is_active,
             "members": counts.get(t.id, 0), "categories": categories.get(t.id, [])}
            for t in (await db.execute(select(Team).order_by(Team.name))).scalars()]


@router.get("/permissions")
async def list_permissions():
    return [{"code": k, "label": v} for k, v in P.ALL.items()]


# ---------------------------------------------------------------- teams

class TeamIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=300)
    is_active: bool = True
    # Categories this team does. Ones left out are not unmapped: a category moves by adding it to another team.
    category_ids: list[uuid.UUID] = []


async def _take_categories(db: AsyncSession, actor: Actor, t: Team, category_ids: list[uuid.UUID]) -> None:
    """Map categories to the team and move their services to it. Requests already created stay with their team."""
    cats = (await db.execute(select(ServiceCategory).where(ServiceCategory.id.in_(category_ids)))).scalars().all()
    if len(cats) != len(set(category_ids)):
        raise InvalidInput("Pick categories from the list.")
    new = [c for c in cats if c.team_id != t.id]  # already ours: leave services an admin gave to another team
    if new and not t.is_active:
        raise InvalidInput("An inactive team cannot take on categories.")
    for c in new:
        c.team_id = t.id
        await db.execute(update(Service).where(Service.category_id == c.id).values(team_id=t.id))
        audit.record(db, actor, "admin", f"Category {c.name} mapped to {t.name}")


async def _unique(db: AsyncSession, model, column, value: str, exclude: uuid.UUID | None, what: str) -> None:
    q = select(model.id).where(func.lower(column) == value.strip().lower())
    if exclude:
        q = q.where(model.id != exclude)
    if (await db.execute(q)).first():
        raise DomainError(f"A {what} with this name already exists.", code="duplicate")


@router.post("/teams", status_code=201)
async def create_team(body: TeamIn, actor: Actor = Depends(users_admin), db: AsyncSession = Depends(get_db)):
    await _unique(db, Team, Team.name, body.name, None, "team")
    t = Team(name=body.name.strip(), description=body.description, is_active=body.is_active)
    db.add(t)
    await db.flush()
    audit.record(db, actor, "admin", f"Team {t.name} created")
    await _take_categories(db, actor, t, body.category_ids)
    return {"id": t.id}


@router.put("/teams/{team_id}")
async def update_team(team_id: uuid.UUID, body: TeamIn, actor: Actor = Depends(users_admin), db: AsyncSession = Depends(get_db)):
    t = await db.get(Team, team_id)
    if t is None:
        raise NotFound("Team not found.")
    await _unique(db, Team, Team.name, body.name, t.id, "team")
    t.name, t.description, t.is_active = body.name.strip(), body.description, body.is_active
    audit.record(db, actor, "admin", f"Team {t.name} updated")
    await _take_categories(db, actor, t, body.category_ids)
    return {"ok": True}


# ---------------------------------------------------------------- roles

class RoleIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    description: str | None = Field(default=None, max_length=300)
    permissions: list[str]


@router.get("/roles")
async def list_roles(_: Actor = Depends(users_admin), db: AsyncSession = Depends(get_db)):
    counts = dict((await db.execute(select(UserRole.role_id, func.count()).group_by(UserRole.role_id))).all())
    return [{"id": r.id, "name": r.name, "description": r.description, "permissions": r.permissions,
             "is_system": r.is_system, "users": counts.get(r.id, 0)}
            for r in (await db.execute(select(Role).order_by(Role.name))).scalars()]


def _check_permissions(perms: list[str]) -> list[str]:
    unknown = set(perms) - set(P.ALL)
    if unknown:
        raise InvalidInput(f"Unknown permission: {', '.join(sorted(unknown))}")
    return sorted(set(perms))


@router.post("/roles", status_code=201)
async def create_role(body: RoleIn, actor: Actor = Depends(users_admin), db: AsyncSession = Depends(get_db)):
    await _unique(db, Role, Role.name, body.name, None, "role")
    r = Role(name=body.name.strip(), description=body.description, permissions=_check_permissions(body.permissions))
    db.add(r)
    await db.flush()
    audit.record(db, actor, "admin", f"Role {r.name} created: {', '.join(r.permissions) or 'no permissions'}")
    return {"id": r.id}


@router.put("/roles/{role_id}")
async def update_role(role_id: uuid.UUID, body: RoleIn, actor: Actor = Depends(users_admin), db: AsyncSession = Depends(get_db)):
    r = await db.get(Role, role_id)
    if r is None:
        raise NotFound("Role not found.")
    if r.is_system:
        raise DomainError("The Administrator role always has every permission.", code="system_role")
    await _unique(db, Role, Role.name, body.name, r.id, "role")
    r.name, r.description, r.permissions = body.name.strip(), body.description, _check_permissions(body.permissions)
    audit.record(db, actor, "admin", f"Role {r.name} updated: {', '.join(r.permissions) or 'no permissions'}")
    return {"ok": True}


# ---------------------------------------------------------------- staff users

class Membership(BaseModel):
    team_id: uuid.UUID
    is_lead: bool = False


class StaffIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=200)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=30)
    role_ids: list[uuid.UUID] = []
    teams: list[Membership] = []
    is_active: bool = True


async def _staff_out(db: AsyncSession, users: list[User]) -> list[dict]:
    ids = [u.id for u in users]
    roles, teams = {}, {}
    if ids:
        for uid, rid, name in (await db.execute(select(UserRole.user_id, Role.id, Role.name).join(Role, Role.id == UserRole.role_id)
                                                .where(UserRole.user_id.in_(ids)))).all():
            roles.setdefault(uid, []).append({"id": rid, "name": name})
        for uid, tid, name, lead in (await db.execute(
            select(TeamMember.user_id, Team.id, Team.name, TeamMember.is_lead).join(Team, Team.id == TeamMember.team_id)
            .where(TeamMember.user_id.in_(ids)))).all():
            teams.setdefault(uid, []).append({"team_id": tid, "name": name, "is_lead": lead})
    return [{"id": u.id, "full_name": u.full_name, "email": u.email, "phone": u.phone, "is_active": u.is_active,
             "has_password": bool(u.password_hash), "last_login_at": u.last_login_at,
             "roles": roles.get(u.id, []), "teams": teams.get(u.id, [])} for u in users]


@router.get("/users")
async def list_users(_: Actor = Depends(users_admin), db: AsyncSession = Depends(get_db)):
    users = (await db.execute(select(User).where(User.kind == "staff").order_by(User.full_name))).scalars().all()
    return await _staff_out(db, users)


async def _apply_staff(db: AsyncSession, user: User, body: StaffIn) -> None:
    if body.role_ids and len((await db.execute(select(Role.id).where(Role.id.in_(body.role_ids)))).all()) != len(set(body.role_ids)):
        raise InvalidInput("Unknown role.")
    team_ids = {m.team_id for m in body.teams}
    if team_ids and len((await db.execute(select(Team.id).where(Team.id.in_(team_ids)))).all()) != len(team_ids):
        raise InvalidInput("Unknown team.")
    await db.execute(delete(UserRole).where(UserRole.user_id == user.id))
    await db.execute(delete(TeamMember).where(TeamMember.user_id == user.id))
    for rid in set(body.role_ids):
        db.add(UserRole(user_id=user.id, role_id=rid))
    for m in {m.team_id: m for m in body.teams}.values():
        db.add(TeamMember(team_id=m.team_id, user_id=user.id, is_lead=m.is_lead))
    await db.flush()


async def _admins_left(db: AsyncSession) -> int:
    rows = (await db.execute(select(User.id, Role.permissions).join(UserRole, UserRole.user_id == User.id)
                             .join(Role, Role.id == UserRole.role_id)
                             .where(User.is_active.is_(True), User.kind == "staff"))).all()
    return len({uid for uid, perms in rows if P.MANAGE_USERS in (perms or [])})


@router.post("/users", status_code=201)
async def create_user(body: StaffIn, tasks: BackgroundTasks, actor: Actor = Depends(users_admin),
                      db: AsyncSession = Depends(get_db)):
    if await accounts.user_by_email(db, body.email):
        raise DomainError("Someone already has this email as their user ID.", code="email_taken")
    u = User(email=accounts.normalise_email(body.email), full_name=body.full_name.strip(), phone=body.phone, kind="staff",
             is_active=body.is_active)
    db.add(u)
    await db.flush()
    await _apply_staff(db, u, body)
    link = await accounts.password_link(db, u, "set")
    accounts.send_set_password(tasks, u, link, f"An account has been created for you on the {settings.firm_name} workspace.")
    audit.record(db, actor, "admin", f"Staff user {u.email} created")
    return {"id": u.id, **_dev_link(link)}


@router.put("/users/{user_id}")
async def update_user(user_id: uuid.UUID, body: StaffIn, actor: Actor = Depends(users_admin), db: AsyncSession = Depends(get_db)):
    u = await db.get(User, user_id)
    if u is None or u.kind != "staff":
        raise NotFound("User not found.")
    other = await accounts.user_by_email(db, body.email)
    if other and other.id != u.id:
        raise DomainError("Someone already has this email as their user ID.", code="email_taken")
    u.email, u.full_name, u.phone, u.is_active = accounts.normalise_email(body.email), body.full_name.strip(), body.phone, body.is_active
    await _apply_staff(db, u, body)
    if await _admins_left(db) == 0:
        raise DomainError("At least one active user must keep the 'Manage staff, roles and teams' permission.",
                          code="last_admin")
    audit.record(db, actor, "admin", f"Staff user {u.email} updated")
    return {"ok": True}


@router.post("/users/{user_id}/send-link")
async def send_link(user_id: uuid.UUID, tasks: BackgroundTasks, actor: Actor = Depends(users_admin),
                    db: AsyncSession = Depends(get_db)):
    u = await db.get(User, user_id)
    if u is None or u.kind != "staff":
        raise NotFound("User not found.")
    link = await accounts.password_link(db, u, "set" if not u.password_hash else "reset")
    accounts.send_set_password(tasks, u, link, "Here is a new link to set your password.")
    audit.record(db, actor, "admin", f"Password link sent to {u.email}")
    return {"ok": True, **_dev_link(link)}


# ---------------------------------------------------------------- catalog

class CategoryIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    sort: int = 0


@router.get("/categories")
async def list_categories(db: AsyncSession = Depends(get_db)):
    by_team: dict[uuid.UUID, list[dict]] = {}
    for cid, tid, name, n in (await db.execute(
            select(Service.category_id, Team.id, Team.name, func.count()).join(Team, Team.id == Service.team_id)
            .group_by(Service.category_id, Team.id, Team.name).order_by(Team.name))).all():
        by_team.setdefault(cid, []).append({"team_id": tid, "name": name, "services": n})
    return [{"id": c.id, "name": c.name, "sort": c.sort, "team_id": c.team_id, "teams": by_team.get(c.id, []),
             "services": sum(t["services"] for t in by_team.get(c.id, []))}
            for c in (await db.execute(select(ServiceCategory).order_by(ServiceCategory.sort, ServiceCategory.name))).scalars()]


@router.post("/categories", status_code=201)
async def create_category(body: CategoryIn, actor: Actor = Depends(catalog_admin), db: AsyncSession = Depends(get_db)):
    await _unique(db, ServiceCategory, ServiceCategory.name, body.name, None, "category")
    c = ServiceCategory(name=body.name.strip(), sort=body.sort)
    db.add(c)
    await db.flush()
    audit.record(db, actor, "admin", f"Category {c.name} created")
    return {"id": c.id}


@router.put("/categories/{category_id}")
async def update_category(category_id: uuid.UUID, body: CategoryIn, actor: Actor = Depends(catalog_admin),
                          db: AsyncSession = Depends(get_db)):
    c = await db.get(ServiceCategory, category_id)
    if c is None:
        raise NotFound("Category not found.")
    await _unique(db, ServiceCategory, ServiceCategory.name, body.name, c.id, "category")
    c.name, c.sort = body.name.strip(), body.sort
    return {"ok": True}


class FieldIn(BaseModel):
    label: str = Field(min_length=1, max_length=200)
    kind: str = Field(default="text", pattern="^(text|choice)$")
    options: list[str] = []
    required: bool = False


class DocIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    explanation: str | None = Field(default=None, max_length=2000)
    types: list[str] = Field(min_length=1)  # document type codes the customer can choose from
    required: bool = True


class FeeIn(BaseModel):
    kind: str = Field(pattern="^(professional|government|late_fee|requirement)$")
    label: str = Field(min_length=1, max_length=200)
    amount_min: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    amount_max: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    unit: str | None = Field(default=None, max_length=60)
    note: str | None = Field(default=None, max_length=300)


class StepIn(BaseModel):
    name: str = Field(min_length=1, max_length=400)
    checklist: list[str] = []


class ServiceIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    slug: str | None = Field(default=None, max_length=120)
    category_id: uuid.UUID
    team_id: uuid.UUID
    summary: str = Field(min_length=2, max_length=400)
    description: str | None = Field(default=None, max_length=8000)
    timeline_min_days: int | None = Field(default=None, ge=0, le=3650)
    timeline_max_days: int | None = Field(default=None, ge=0, le=3650)
    timeline_working_days: bool = False
    timeline_condition: str | None = Field(default=None, max_length=300)
    turnaround_days: int = Field(ge=1, le=3650)
    deployed: bool = False
    sort: int = 0
    uses_estimate: bool = True
    uses_advance: bool = False
    uses_review: bool = False
    uses_pre_delivery: bool = False
    uses_final: bool = False
    fields: list[FieldIn] = []
    documents: list[DocIn] = []
    steps: list[StepIn] = Field(min_length=1)
    fees: list[FeeIn] = []
    eligibility: list[str] = []
    deadlines: list[str] = []
    details: list[str] = []


def _slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")[:120] or "service"


@router.get("/services")
async def list_services(db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(
        select(Service, ServiceCategory.name, Team.name).join(ServiceCategory, ServiceCategory.id == Service.category_id)
        .join(Team, Team.id == Service.team_id).order_by(ServiceCategory.sort, ServiceCategory.name, Service.sort, Service.name)
    )).all()
    priced = set((await db.execute(select(ServiceFee.service_id).where(
        ServiceFee.kind == "professional", ServiceFee.amount_min.is_not(None)))).scalars())
    return [{"id": s.id, "name": s.name, "slug": s.slug, "category": c, "team": t, "deployed": s.deployed,
             "timeline": timeline_out(s), "turnaround_days": s.turnaround_days, "priced": s.id in priced,
             "uses": {"estimate": s.uses_estimate, "advance": s.uses_advance, "review": s.uses_review,
                      "pre_delivery": s.uses_pre_delivery, "final": s.uses_final}} for s, c, t in rows]


@router.get("/services/{service_id}")
async def get_service(service_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    s = await db.get(Service, service_id)
    if s is None:
        raise NotFound("Service not found.")
    detail = await service_detail(db, s)
    steps = (await db.execute(select(ServiceStep).where(ServiceStep.service_id == s.id).order_by(ServiceStep.sort))).scalars()
    detail.update(category_id=s.category_id, team_id=s.team_id, turnaround_days=s.turnaround_days, deployed=s.deployed,
                  sort=s.sort, uses_estimate=s.uses_estimate, uses_advance=s.uses_advance, uses_review=s.uses_review,
                  uses_pre_delivery=s.uses_pre_delivery, uses_final=s.uses_final,
                  steps=[{"name": st.name, "checklist": st.checklist} for st in steps])
    return detail


async def _save_service(db: AsyncSession, s: Service, body: ServiceIn) -> None:
    if await db.get(ServiceCategory, body.category_id) is None:
        raise InvalidInput("Pick a category.")
    if await db.get(Team, body.team_id) is None:
        raise InvalidInput("Pick the team that does this service.")
    slug = _slug(body.slug or body.name)
    clash = (await db.execute(select(Service.id).where(Service.slug == slug, Service.id != s.id))).first()
    if clash:
        raise DomainError("Another service already uses this web address (slug).", code="duplicate")
    for f in body.fields:
        if f.kind == "choice" and len([o for o in f.options if o.strip()]) < 2:
            raise InvalidInput(f"Give at least two options for “{f.label}”.")
    names = [d.name.strip().lower() for d in body.documents]
    if len(set(names)) != len(names):
        raise InvalidInput("Two documents have the same heading. Give each its own.")
    if doctypes.OTHER_NAME.lower() in names:
        raise InvalidInput("“Other” is always offered to the customer. Use another heading.")
    types = {t.code: t for t in (await db.execute(select(DocumentType))).scalars()}
    if unknown := {c for d in body.documents for c in d.types} - types.keys():
        raise InvalidInput(f"Unknown document type: {', '.join(sorted(unknown))}.")
    if body.timeline_min_days is not None and body.timeline_max_days is not None and body.timeline_min_days > body.timeline_max_days:
        raise InvalidInput("The shortest timeline is longer than the longest.")
    for f in body.fees:
        if f.amount_max is not None and (f.amount_min is None or f.amount_max < f.amount_min):
            raise InvalidInput(f"Check the amounts of “{f.label}”: the range should go from low to high.")
    for k in ("name", "category_id", "team_id", "summary", "description", "timeline_min_days", "timeline_max_days",
              "timeline_working_days", "timeline_condition", "turnaround_days", "deployed", "sort", "uses_estimate", "uses_advance", "uses_review", "uses_pre_delivery", "uses_final"):
        setattr(s, k, getattr(body, k))
    s.slug = slug
    await db.flush()
    for model in (ServiceField, ServiceDocument, ServiceStep, ServiceFee, ServiceNote):
        await db.execute(delete(model).where(model.service_id == s.id))
    for i, f in enumerate(body.fields):
        db.add(ServiceField(service_id=s.id, label=f.label.strip(), kind=f.kind, sort=i, required=f.required,
                            options=[o.strip() for o in f.options if o.strip()] if f.kind == "choice" else []))
    for i, d in enumerate(body.documents):
        doc = ServiceDocument(service_id=s.id, name=d.name.strip(), explanation=(d.explanation or "").strip() or None,
                              required=d.required, sort=i)
        db.add(doc)
        await db.flush()
        db.add_all(ServiceDocumentType(service_document_id=doc.id, document_type_id=types[c].id, sort=n)
                   for n, c in enumerate(dict.fromkeys(d.types)))
    for i, f in enumerate(body.fees):
        db.add(ServiceFee(service_id=s.id, sort=i, **f.model_dump()))
    for kind, lines in (("eligibility", body.eligibility), ("deadline", body.deadlines), ("detail", body.details)):
        db.add_all(ServiceNote(service_id=s.id, kind=kind, text=t.strip(), sort=i) for i, t in enumerate(lines) if t.strip())
    for i, st in enumerate(body.steps):
        db.add(ServiceStep(service_id=s.id, name=st.name.strip(), sort=i,
                           checklist=[c.strip() for c in st.checklist if c.strip()]))
    await db.flush()


@router.post("/services", status_code=201)
async def create_service(body: ServiceIn, actor: Actor = Depends(catalog_admin), db: AsyncSession = Depends(get_db)):
    s = Service(name=body.name, slug=_slug(body.slug or body.name), category_id=body.category_id, team_id=body.team_id,
                summary=body.summary, turnaround_days=body.turnaround_days)
    db.add(s)
    await _save_service(db, s, body)
    audit.record(db, actor, "admin", f"Service {s.name} created")
    return {"id": s.id}


@router.put("/services/{service_id}")
async def update_service(service_id: uuid.UUID, body: ServiceIn, actor: Actor = Depends(catalog_admin),
                         db: AsyncSession = Depends(get_db)):
    s = await db.get(Service, service_id)
    if s is None:
        raise NotFound("Service not found.")
    await _save_service(db, s, body)
    audit.record(db, actor, "admin", f"Service {s.name} updated")
    return {"ok": True}


class DeployIn(BaseModel):
    deployed: bool


@router.put("/services/{service_id}/deployed")
async def set_deployed(service_id: uuid.UUID, body: DeployIn, actor: Actor = Depends(catalog_admin),
                       db: AsyncSession = Depends(get_db)):
    s = await db.get(Service, service_id)
    if s is None:
        raise NotFound("Service not found.")
    s.deployed = body.deployed
    audit.record(db, actor, "admin", f"Service {s.name} {'published' if s.deployed else 'withdrawn from customers'}")
    return {"ok": True}


# ---------------------------------------------------------------- document type master

class DocumentTypeIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    is_active: bool = True


@router.get("/document-types")
async def list_document_types(db: AsyncSession = Depends(get_db)):
    used = dict((await db.execute(select(ServiceDocumentType.document_type_id, func.count())
                                  .group_by(ServiceDocumentType.document_type_id))).all())
    return [{"id": t.id, "code": t.code, "name": t.name, "description": t.description, "is_active": t.is_active,
             "used": used.get(t.id, 0)}
            for t in (await db.execute(select(DocumentType).order_by(DocumentType.sort, DocumentType.name))).scalars()]


@router.post("/document-types", status_code=201)
async def create_document_type(body: DocumentTypeIn, actor: Actor = Depends(catalog_admin), db: AsyncSession = Depends(get_db)):
    await _unique(db, DocumentType, DocumentType.name, body.name, None, "document type")
    code = _slug(body.name).replace("-", "_").upper()[:60]
    await _unique(db, DocumentType, DocumentType.code, code, None, "document type")
    last = (await db.execute(select(func.max(DocumentType.sort)).where(DocumentType.code != doctypes.OTHER_CODE))).scalar() or 0
    t = DocumentType(code=code, name=body.name.strip(), description=body.description, is_active=body.is_active, sort=last + 1)
    db.add(t)
    await db.flush()
    audit.record(db, actor, "admin", f"Document type {t.name} created")
    return {"id": t.id, "code": t.code}


@router.put("/document-types/{type_id}")
async def update_document_type(type_id: uuid.UUID, body: DocumentTypeIn, actor: Actor = Depends(catalog_admin),
                               db: AsyncSession = Depends(get_db)):
    t = await db.get(DocumentType, type_id)
    if t is None:
        raise NotFound("Document type not found.")
    if t.code == doctypes.OTHER_CODE and not body.is_active:
        raise InvalidInput("“Other document” is always needed.")
    await _unique(db, DocumentType, DocumentType.name, body.name, t.id, "document type")
    t.name, t.description, t.is_active = body.name.strip(), body.description, body.is_active
    audit.record(db, actor, "admin", f"Document type {t.name} updated")
    return {"ok": True}


# ---------------------------------------------------------------- status master

class StatusIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    customer_label: str = Field(min_length=2, max_length=120)
    pending_with: str | None = Field(default=None, pattern="^(customer|third_party|agent)$")
    pauses_sla: bool = False
    is_active: bool = True
    sort: int | None = None


@router.get("/statuses")
async def list_statuses(db: AsyncSession = Depends(get_db)):
    used = dict((await db.execute(select(ServiceRequest.status_code, func.count()).where(
        ServiceRequest.status_code.not_in(S.CLOSED)).group_by(ServiceRequest.status_code))).all())
    return [{"code": s.code, "name": s.name, "kind": s.kind, "sort": s.sort, "pending_with": s.pending_with,
             "queue": S.queue_of(s), "pauses_sla": s.pauses_sla, "customer_label": s.customer_label,
             "is_active": s.is_active, "required": s.kind == "system" or s.code in S.REQUIRED_AGENT,
             "open_requests": used.get(s.code, 0)} for s in (await S.all_statuses(db)).values()]


@router.post("/statuses", status_code=201)
async def create_status(body: StatusIn, actor: Actor = Depends(status_admin), db: AsyncSession = Depends(get_db)):
    """A new agent status: the agent can pick it while work is in progress."""
    code = _slug(body.name).replace("-", "_")[:40]
    if await db.get(Status, code) or (await db.execute(select(Status.code).where(func.lower(Status.name) == body.name.strip().lower()))).first():
        raise DomainError("A status with this name already exists.", code="duplicate")
    last = (await db.execute(select(func.max(Status.sort)).where(Status.kind == "agent"))).scalar() or 0
    s = Status(code=code, name=body.name.strip(), kind="agent", sort=body.sort if body.sort is not None else last + 1,
               pending_with=body.pending_with or "agent", pauses_sla=body.pauses_sla,
               customer_label=body.customer_label.strip(), is_active=body.is_active)
    db.add(s)
    audit.record(db, actor, "admin", f"Status {s.name} added")
    return {"code": s.code}


@router.put("/statuses/{code}")
async def update_status(code: str, body: StatusIn, actor: Actor = Depends(status_admin), db: AsyncSession = Depends(get_db)):
    s = await db.get(Status, code)
    if s is None:
        raise NotFound("Status not found.")
    s.name, s.customer_label = body.name.strip(), body.customer_label.strip()
    if s.kind == "agent":
        if not body.is_active and code in S.REQUIRED_AGENT:
            raise DomainError(f"{s.name} is used when a ticket waits for the customer, so it stays on.", code="required")
        if not body.is_active and s.is_active:
            in_use = (await db.execute(select(func.count()).select_from(ServiceRequest)
                                       .where(ServiceRequest.status_code == code))).scalar()
            if in_use:
                raise DomainError(f"{in_use} request(s) are in this status. Move them first.", code="in_use")
        s.pending_with, s.pauses_sla, s.is_active = body.pending_with or "agent", body.pauses_sla, body.is_active
        if body.sort is not None:
            s.sort = body.sort
    audit.record(db, actor, "admin", f"Status {s.name} updated")
    return {"ok": True}
