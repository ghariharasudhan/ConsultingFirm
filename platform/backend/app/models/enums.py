"""Status dimensions. Each is independent; the customer-facing label is derived
from them in app/services/status.py rather than stored as one combined status."""

from enum import StrEnum


class UserKind(StrEnum):
    STAFF = "staff"
    CUSTOMER = "customer"


class StaffRole(StrEnum):
    MEMBER = "member"
    REVIEWER = "reviewer"
    TEAM_LEAD = "team_lead"
    FINANCE = "finance"
    ADMIN = "admin"


class PaymentStage(StrEnum):
    ADVANCE = "advance"  # invoice at start; work beyond the first step waits for payment
    BEFORE_DELIVERY = "before_delivery"  # invoice when work is complete; delivery waits for payment
    AFTER_DELIVERY = "after_delivery"  # invoice on delivery
    NONE = "none"  # no payment tracking


class Cardinality(StrEnum):
    SINGLE = "single"
    MULTIPLE = "multiple"


class RequestStatus(StrEnum):
    DRAFT = "draft"
    SUBMITTED = "submitted"  # in team queue, not yet picked up
    IN_PROGRESS = "in_progress"
    DELIVERED = "delivered"
    CLOSED = "closed"
    CANCELLED = "cancelled"


class ReviewStatus(StrEnum):
    NOT_REQUIRED = "not_required"
    NOT_STARTED = "not_started"
    PENDING = "pending"
    RETURNED = "returned"
    APPROVED = "approved"


class CommercialStatus(StrEnum):
    NOT_REQUIRED = "not_required"
    ESTIMATE_PENDING = "estimate_pending"  # firm must prepare an estimate
    ESTIMATE_SENT = "estimate_sent"
    ESTIMATE_APPROVED = "estimate_approved"
    ESTIMATE_REJECTED = "estimate_rejected"


class PaymentStatus(StrEnum):
    NOT_REQUIRED = "not_required"
    NOT_REQUESTED = "not_requested"
    PENDING = "pending"
    PARTIALLY_PAID = "partially_paid"
    PAID = "paid"
    WAIVED = "waived"


class StepStatus(StrEnum):
    TODO = "todo"
    IN_PROGRESS = "in_progress"
    DONE = "done"


class DocumentStatus(StrEnum):
    PENDING = "pending"
    RECEIVED = "received"
    VERIFIED = "verified"
    REJECTED = "rejected"


class QueryStatus(StrEnum):
    OPEN = "open"
    RESPONDED = "responded"
    CLOSED = "closed"


class EstimateStatus(StrEnum):
    DRAFT = "draft"
    SENT = "sent"
    APPROVED = "approved"
    REJECTED = "rejected"
    SUPERSEDED = "superseded"


class InvoiceStatus(StrEnum):
    ISSUED = "issued"
    PARTIALLY_PAID = "partially_paid"
    PAID = "paid"
    WAIVED = "waived"
    CANCELLED = "cancelled"


class PaymentRecordStatus(StrEnum):
    SUBMITTED = "submitted"  # customer uploaded proof, awaiting finance
    VERIFIED = "verified"
    REJECTED = "rejected"


class Priority(StrEnum):
    NORMAL = "normal"
    URGENT = "urgent"
