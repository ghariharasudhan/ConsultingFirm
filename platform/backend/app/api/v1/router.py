from fastapi import APIRouter

from app.api.v1.endpoints import admin, auth, catalog, customers, exports, files, portal, public, registrations, work

api_router = APIRouter(prefix="/api/v1")
for module in (auth, catalog, public, portal, work, customers, registrations, admin, files, exports):
    api_router.include_router(module.router)
