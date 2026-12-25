from fastapi import APIRouter

from app.api.v1.endpoints import admin, auth, catalog, exports, files, portal, public, registrations, work

api_router = APIRouter(prefix="/api/v1")
for module in (auth, catalog, public, portal, work, registrations, admin, files, exports):
    api_router.include_router(module.router)
