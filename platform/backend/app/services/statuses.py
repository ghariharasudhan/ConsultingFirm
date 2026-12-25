"""The fixed part of the status master: system statuses and what each one means for the workflow."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Status

SUBMITTED, ESTIMATE, ADVANCE, IN_PROGRESS = "submitted", "estimate", "advance", "in_progress"
CLIENT_INPUTS, THIRD_PARTY = "client_inputs", "third_party"
REVIEW, PRE_DELIVERY, FINAL_PAYMENT, COMPLETED, CANCELLED = "review", "pre_delivery", "final_payment", "completed", "cancelled"

# Status code -> payment stage collected while the request is in that status.
PAYMENT_STAGE = {ESTIMATE: "estimate", ADVANCE: "advance", PRE_DELIVERY: "pre_delivery", FINAL_PAYMENT: "final"}
CLOSED = {COMPLETED, CANCELLED}
# Statuses the agent can cancel from (before any work has started).
CANCELLABLE = {SUBMITTED, ESTIMATE, ADVANCE}

# (code, name, kind, pending_with for agent statuses, pauses SLA, customer label)
DEFAULTS = [
    (SUBMITTED, "Submitted", "system", None, False, "Received – our expert is checking your documents"),
    (ESTIMATE, "Estimate Approval", "system", None, False, "Estimate waiting for your approval"),
    (ADVANCE, "Advance Payment", "system", None, False, "Payment due before we start"),
    (IN_PROGRESS, "Work In Progress", "system", None, False, "We are working on it"),
    (CLIENT_INPUTS, "Client Inputs", "agent", "customer", True, "We have a question for you"),
    (THIRD_PARTY, "Third Party", "agent", "third_party", True, "Waiting on the authority"),
    (REVIEW, "Review", "system", None, False, "We are working on it"),
    (PRE_DELIVERY, "Pre-Delivery Payment", "system", None, False, "Payment due before delivery"),
    (FINAL_PAYMENT, "Final Payment", "system", None, False, "Delivered – payment due"),
    (COMPLETED, "Completed", "system", None, False, "Completed"),
    (CANCELLED, "Cancelled", "system", None, False, "Cancelled"),
]

# Agent statuses the workflow itself relies on: they can be renamed but not turned off.
REQUIRED_AGENT = {CLIENT_INPUTS}

# Who holds the request while it is in a system status.
QUEUE = {SUBMITTED: "service_team", ESTIMATE: "finance", ADVANCE: "finance", IN_PROGRESS: "service_team",
         REVIEW: "review", PRE_DELIVERY: "finance", FINAL_PAYMENT: "finance"}


def queue_of(status: Status) -> str | None:
    if status.code in CLOSED:
        return None
    return QUEUE.get(status.code, "service_team")


async def ensure_defaults(db: AsyncSession) -> None:
    """Insert any missing default status. Existing rows (and admin edits to them) are left alone."""
    have = set((await db.execute(select(Status.code))).scalars())
    for i, (code, name, kind, pending, pauses, label) in enumerate(DEFAULTS):
        if code not in have:
            db.add(Status(code=code, name=name, kind=kind, sort=(i + 1) * 10, pending_with=pending,
                          pauses_sla=pauses, customer_label=label))
    await db.flush()


async def all_statuses(db: AsyncSession) -> dict[str, Status]:
    return {s.code: s for s in (await db.execute(select(Status).order_by(Status.sort))).scalars()}
