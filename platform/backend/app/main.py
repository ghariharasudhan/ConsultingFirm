import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from starlette.middleware.sessions import SessionMiddleware

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.errors import register_error_handlers
from app.core.logging import configure_logging

configure_logging()
log = logging.getLogger("app")


@asynccontextmanager
async def lifespan(_: FastAPI):
    scheduler = None
    if settings.enable_scheduler and settings.app_env != "test":
        from app.services.scheduler import start_scheduler
        scheduler = start_scheduler()
    log.info("Started (%s, auth=%s)", settings.app_env, settings.auth_type)
    yield
    if scheduler:
        scheduler.shutdown(wait=False)


app = FastAPI(title=f"{settings.firm_name} – Service Platform API", version="0.1.0", lifespan=lifespan)
# Only holds Authlib's transient OIDC state during the Entra redirect; the
# app's own session is the cf_session JWT cookie.
app.add_middleware(SessionMiddleware, secret_key=settings.session_secret, https_only=settings.session_cookie_secure)
register_error_handlers(app)
app.include_router(api_router)


@app.get("/health")
async def health():
    return {"status": "ok"}
