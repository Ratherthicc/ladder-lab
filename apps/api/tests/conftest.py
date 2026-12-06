"""Shared fixtures. Tests run against the Neon `test` branch, never `develop`.

DATABASE_URL is overridden before the app reads its settings, so nothing in a test run can reach
the `develop` database. Each test runs inside a transaction that is rolled back afterwards.
"""

import asyncio
import os
import re
import sys
import uuid
from collections.abc import AsyncIterator, Mapping
from datetime import UTC, datetime
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from httpx import ASGITransport, AsyncClient
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

API_DIR = Path(__file__).resolve().parent.parent


class _TestSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=API_DIR / ".env", extra="ignore")

    test_database_url: str | None = None


_test_database_url = _TestSettings().test_database_url
os.environ["DATABASE_URL"] = _test_database_url or "postgresql://unset:unset@localhost:5432/unset"

from ladderlab_api.auth.email import EmailMessage, get_email_sender  # noqa: E402
from ladderlab_api.auth.models import Account, PasswordLogin  # noqa: E402
from ladderlab_api.auth.passwords import hash_password  # noqa: E402
from ladderlab_api.auth.sessions import SESSION_COOKIE, start_session  # noqa: E402
from ladderlab_api.config import get_settings  # noqa: E402
from ladderlab_api.db import get_session  # noqa: E402
from ladderlab_api.main import create_app  # noqa: E402

TEST_PASSWORD = "correct horse battery"


def pytest_asyncio_loop_factories(
    config: pytest.Config, item: pytest.Item
) -> Mapping[str, type[asyncio.AbstractEventLoop]] | None:
    """Async psycopg can't run on Windows' default ProactorEventLoop."""
    if sys.platform == "win32":
        return {"selector": asyncio.SelectorEventLoop}
    return None


class Outbox:
    """Captures emails instead of printing them."""

    def __init__(self) -> None:
        self.messages: list[EmailMessage] = []

    async def send(self, message: EmailMessage) -> None:
        self.messages.append(message)

    def last_token(self) -> str:
        match = re.search(r"token=([\w-]+)", self.messages[-1].body)
        assert match is not None, "the last email has no link with a token"
        return match.group(1)


@pytest.fixture(scope="session")
def migrated_database() -> None:
    if _test_database_url is None:
        pytest.fail("Set TEST_DATABASE_URL in apps/api/.env to a Neon `test` branch.")
    command.upgrade(Config(API_DIR / "alembic.ini"), "head")


@pytest.fixture
async def db_connection(migrated_database: None) -> AsyncIterator[AsyncConnection]:
    engine = create_async_engine(get_settings().database_url, poolclass=NullPool)
    async with engine.connect() as connection:
        transaction = await connection.begin()
        yield connection
        await transaction.rollback()
    await engine.dispose()


@pytest.fixture
async def db(db_connection: AsyncConnection) -> AsyncIterator[AsyncSession]:
    """Commits inside the app only release a savepoint, so the outer rollback still undoes them."""
    async with AsyncSession(
        bind=db_connection, join_transaction_mode="create_savepoint", expire_on_commit=False
    ) as session:
        yield session


@pytest.fixture
def outbox() -> Outbox:
    return Outbox()


@pytest.fixture
async def client(db: AsyncSession, outbox: Outbox) -> AsyncIterator[AsyncClient]:
    """An HTTPS client, so the Secure session cookie is sent back like a browser would."""
    app = create_app()
    app.dependency_overrides[get_session] = lambda: db
    app.dependency_overrides[get_email_sender] = lambda: outbox
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="https://ladderlab.test",
        headers={"Origin": get_settings().web_origin},
    ) as client:
        yield client


async def create_account(db: AsyncSession, email: str, *, verified: bool = True) -> Account:
    account = Account(
        email=email,
        display_name=email.split("@")[0],
        email_verified_at=datetime.now(UTC) if verified else None,
    )
    db.add(account)
    await db.flush()
    db.add(PasswordLogin(account_id=account.id, password_hash=await hash_password(TEST_PASSWORD)))
    await db.commit()
    return account


@pytest.fixture
async def account(db: AsyncSession) -> Account:
    return await create_account(db, f"learner-{uuid.uuid4().hex[:8]}@example.com")


@pytest.fixture
async def signed_in_client(client: AsyncClient, db: AsyncSession, account: Account) -> AsyncClient:
    """Skips the sign-in flow: only the sign-in tests themselves go through it."""
    token = await start_session(db, account.id)
    await db.commit()
    client.cookies.set(SESSION_COOKIE, token, domain="ladderlab.test")
    return client
