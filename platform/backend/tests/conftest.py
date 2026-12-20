import os
import shutil
import tempfile

# Configure an isolated database and storage before the app is imported.
_tmp = tempfile.mkdtemp(prefix="cf-test-")
os.environ.update(APP_ENV="test", DATABASE_URL=f"sqlite+aiosqlite:///{_tmp}/test.db", STORAGE_LOCAL_DIR=f"{_tmp}/storage",
                  AUTH_TYPE="no_password", ENABLE_SCHEDULER="false")

import pytest  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402

from app.core.db import AsyncSessionLocal, Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed.dev import DEV_PASSWORD, STAFF_DOMAIN, Seeder  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
async def database():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        s = Seeder(db)
        await s.setup()
        await db.commit()
    yield
    await engine.dispose()
    shutil.rmtree(_tmp, ignore_errors=True)


class Api:
    """Signed-in test client for one user."""

    def __init__(self, client: AsyncClient):
        self.c = client

    async def get(self, url, **kw):
        r = await self.c.get(f"/api/v1{url}", **kw)
        assert r.status_code < 400, r.text
        return r.json()

    async def post(self, url, expect=None, **kw):
        r = await self.c.post(f"/api/v1{url}", **kw)
        if expect is None:
            assert r.status_code < 400, r.text
        else:
            assert r.status_code == expect, r.text
        return r.json()


@pytest.fixture
def login():
    clients = []

    async def _login(who: str) -> Api:
        c = AsyncClient(transport=ASGITransport(app=app), base_url="http://test")
        clients.append(c)
        if "@" in who:
            r = await c.post("/api/v1/auth/customer/login", json={"email": who, "password": DEV_PASSWORD})
        else:
            r = await c.post("/api/v1/auth/staff/dev-login", json={"email": f"{who}@{STAFF_DOMAIN}"})
        assert r.status_code == 200, r.text
        return Api(c)

    yield _login


@pytest.fixture
async def anon():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


def pdf_file(name="doc.pdf"):
    from app.seed.dev import pdf
    return {"file": (name, pdf(name).read(), "application/pdf")}
