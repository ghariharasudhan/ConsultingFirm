import logging

from fastapi import FastAPI

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.errors import register_error_handlers
from app.core.logging import configure_logging

configure_logging()
log = logging.getLogger("app")

app = FastAPI(title=f"{settings.firm_name} – Service Platform API", version="0.2.0")
register_error_handlers(app)
app.include_router(api_router)


@app.get("/health")
async def health():
    return {"status": "ok"}
