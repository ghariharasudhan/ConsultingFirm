"""Background jobs (APScheduler, in-process). Run on exactly one instance:
set ENABLE_SCHEDULER=false everywhere else."""

import logging
from datetime import timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy import select

from app.core.db import AsyncSessionLocal, utcnow
from app.models import Notification, ServiceRequest
from app.models.enums import RequestStatus
from app.services import activity

log = logging.getLogger("app.scheduler")


async def sla_scan() -> None:
    """Warn assignees (or the team lead if unassigned) about requests due within
    24h or overdue. At most one notification per request per day."""
    async with AsyncSessionLocal() as db:
        now = utcnow()
        soon = now + timedelta(hours=24)
        reqs = (await db.execute(select(ServiceRequest).where(
            ServiceRequest.status.in_([RequestStatus.SUBMITTED, RequestStatus.IN_PROGRESS]),
            ServiceRequest.sla_paused_at.is_(None), ServiceRequest.due_at <= soon))).scalars().all()
        for req in reqs:
            already = (await db.execute(select(Notification.id).where(
                Notification.request_id == req.id, Notification.title.like(f"{req.number}: SLA%"),
                Notification.created_at >= now - timedelta(hours=20)).limit(1))).first()
            if already:
                continue
            from app.services.workflow import team_user_ids
            from app.models.enums import StaffRole
            targets = [req.assignee_id] if req.assignee_id else await team_user_ids(db, req.team_id, StaffRole.TEAM_LEAD)
            state = "breached" if req.due_at < now else "due within 24 hours"
            await activity.notify_staff(db, targets, req, f"{req.number}: SLA {state}")
        await db.commit()
        log.info("SLA scan checked %d requests", len(reqs))


def start_scheduler() -> AsyncIOScheduler:
    s = AsyncIOScheduler(timezone="Asia/Kolkata")
    s.add_job(sla_scan, "interval", minutes=30, id="sla_scan", max_instances=1, coalesce=True)
    s.start()
    return s
