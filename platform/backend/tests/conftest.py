import io
import json
import os
import shutil
import tempfile
from urllib.parse import parse_qs, urlparse

# Configure an isolated database and storage before the app is imported.
_tmp = tempfile.mkdtemp(prefix="cf-test-")
os.environ.update(APP_ENV="test", DATABASE_URL=f"sqlite+aiosqlite:///{_tmp}/test.db", STORAGE_LOCAL_DIR=f"{_tmp}/storage",
                  SMTP_HOST="")

import pytest  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402

from app.core.db import AsyncSessionLocal, Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed.admin import setup  # noqa: E402
from app.seed.catalog import load_catalog  # noqa: E402

ADMIN_EMAIL, PASSWORD = "admin@firm.example.com", "Passw0rd-123"


@pytest.fixture(scope="session", autouse=True)
async def database():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        await setup(db, ADMIN_EMAIL, "Admin", PASSWORD)
        await load_catalog(db)
        await db.commit()
    yield
    await engine.dispose()
    shutil.rmtree(_tmp, ignore_errors=True)


class Api:
    """A test client with its own cookie jar (one signed-in person)."""

    def __init__(self, client: AsyncClient):
        self.c = client

    async def _call(self, method: str, url: str, expect: int | None, **kw):
        r = await self.c.request(method, f"/api/v1{url}", **kw)
        if expect is None:
            assert r.status_code < 400, f"{method} {url} -> {r.status_code} {r.text}"
        else:
            assert r.status_code == expect, f"{method} {url} -> {r.status_code} {r.text}"
        return r.json() if r.content and r.headers.get("content-type", "").startswith("application/json") else r

    async def get(self, url, expect=None, **kw):
        return await self._call("GET", url, expect, **kw)

    async def post(self, url, expect=None, **kw):
        return await self._call("POST", url, expect, **kw)

    async def put(self, url, expect=None, **kw):
        return await self._call("PUT", url, expect, **kw)

    async def patch(self, url, expect=None, **kw):
        return await self._call("PATCH", url, expect, **kw)

    async def delete(self, url, expect=None, **kw):
        return await self._call("DELETE", url, expect, **kw)


@pytest.fixture
async def client():
    clients = []

    async def make() -> Api:
        c = AsyncClient(transport=ASGITransport(app=app), base_url="http://test")
        clients.append(c)
        return Api(c)

    yield make
    for c in clients:
        await c.aclose()


@pytest.fixture
def login(client):
    async def _login(email: str, password: str = PASSWORD) -> Api:
        api = await client()
        await api.post("/auth/login", json={"email": email, "password": password})
        return api

    return _login


def token_of(link: str) -> str:
    return parse_qs(urlparse(link).query)["token"][0]


def pdf(name: str = "doc.pdf"):
    return (name, io.BytesIO(b"%PDF-1.4 test " + name.encode()), "application/pdf")


def form(data: dict) -> dict:
    return {"data": json.dumps(data, default=str)}
