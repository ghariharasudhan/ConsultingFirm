"""Derives the single, plain-language status a customer sees from the internal
status dimensions. Internal details (review, assignment, steps) are never exposed."""

from dataclasses import dataclass

from app.models import ServiceRequest
from app.models.enums import CommercialStatus, PaymentStatus, RequestStatus


@dataclass
class RequestFacts:
    open_queries: int = 0
    docs_needing_upload: int = 0  # pending or rejected
    has_unpaid_blocking_invoice: bool = False
    has_unpaid_invoice: bool = False
    payment_under_review: bool = False  # customer sent proof covering what is owed


@dataclass
class CustomerStatus:
    label: str
    tone: str  # neutral | info | action | success | muted
    action_needed: bool = False
    action: str | None = None  # what the customer should do next


def customer_status(req: ServiceRequest, f: RequestFacts) -> CustomerStatus:
    s = req.status
    if s == RequestStatus.DRAFT:
        return CustomerStatus("Draft – not submitted", "muted", True, "Finish and submit your request")
    if s == RequestStatus.CANCELLED:
        return CustomerStatus("Cancelled", "muted")
    if s == RequestStatus.CLOSED:
        return CustomerStatus("Completed", "success")

    if f.open_queries:
        return CustomerStatus("We have a question for you", "action", True,
                              f"Reply to {f.open_queries} question{'s' if f.open_queries > 1 else ''}")
    if f.docs_needing_upload:
        return CustomerStatus("Documents needed", "action", True,
                              f"Upload {f.docs_needing_upload} document{'s' if f.docs_needing_upload > 1 else ''}")
    if req.commercial_status == CommercialStatus.ESTIMATE_SENT:
        return CustomerStatus("Estimate ready for approval", "action", True, "Review and approve the estimate")
    if f.has_unpaid_blocking_invoice and f.payment_under_review:
        return CustomerStatus("Confirming your payment", "info")
    if f.has_unpaid_blocking_invoice:
        return CustomerStatus("Payment due", "action", True, "Pay the invoice so we can continue")

    if s == RequestStatus.DELIVERED:
        if f.payment_under_review:
            return CustomerStatus("Delivered – confirming your payment", "info")
        if f.has_unpaid_invoice or req.payment_status in {PaymentStatus.PENDING, PaymentStatus.PARTIALLY_PAID}:
            return CustomerStatus("Delivered – payment pending", "action", True, "Pay the outstanding invoice")
        return CustomerStatus("Delivered", "success")
    if s == RequestStatus.SUBMITTED:
        return CustomerStatus("Received – assigning an expert", "info")
    if req.commercial_status == CommercialStatus.ESTIMATE_PENDING:
        return CustomerStatus("Preparing your estimate", "info")
    return CustomerStatus("In progress", "info")
