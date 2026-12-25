"""A small in-process rate limit for public forms and sign-in. Per process only: put a shared
limit (load balancer or WAF) in front of production as well."""

import time
from collections import defaultdict, deque

from app.core.config import settings
from app.core.errors import DomainError

_recent: dict[str, deque] = defaultdict(deque)


def throttle(key: str, *, limit: int, window_s: int, message: str = "Too many attempts. Please wait a few minutes.") -> None:
    if settings.app_env == "test":
        return
    now = time.monotonic()
    q = _recent[key]
    while q and now - q[0] > window_s:
        q.popleft()
    if len(q) >= limit:
        raise DomainError(message, code="rate_limited", status_code=429)
    q.append(now)
