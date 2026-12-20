from fastapi import APIRouter

from app.api.v1.endpoints import auth, catalog, files, finance, notifications, portal, public, work

api_router = APIRouter(prefix="/api/v1")
for module in (auth, catalog, portal, work, finance, files, notifications, public):
    api_router.include_router(module.router)
api_router.include_router(catalog.public_router)
