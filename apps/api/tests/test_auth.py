from datetime import UTC, datetime, timedelta

from httpx import AsyncClient, Response
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from ladderlab_api.auth.models import Account, AccountSession, EmailToken
from ladderlab_api.auth.sessions import SESSION_COOKIE
from tests.conftest import TEST_PASSWORD, Outbox

NEW_PASSWORD = "a brand new passphrase"


async def sign_up(client: AsyncClient, email: str, password: str = NEW_PASSWORD) -> None:
    response = await client.post("/auth/sign-up", json={"email": email, "password": password})
    assert response.status_code == 204


async def sign_in(client: AsyncClient, email: str, password: str) -> Response:
    return await client.post("/auth/sign-in", json={"email": email, "password": password})


async def test_sign_up_then_verify_signs_in(client: AsyncClient, outbox: Outbox) -> None:
    await sign_up(client, "Ana@Example.com")

    response = await client.post("/auth/verify-email", json={"token": outbox.last_token()})
    assert response.status_code == 204

    me = await client.get("/auth/current-account")
    assert me.status_code == 200
    assert me.json()["email"] == "ana@example.com"
    assert me.json()["display_name"] == "ana"
    assert me.json()["is_author"] is False


async def test_password_sign_in_needs_a_verified_email(client: AsyncClient, outbox: Outbox) -> None:
    await sign_up(client, "ana@example.com")

    response = await sign_in(client, "ana@example.com", NEW_PASSWORD)

    assert response.status_code == 403
    assert len(outbox.messages) == 2
    assert SESSION_COOKIE not in client.cookies


async def test_verification_link_works_once(client: AsyncClient, outbox: Outbox) -> None:
    await sign_up(client, "ana@example.com")
    token = outbox.last_token()

    assert (await client.post("/auth/verify-email", json={"token": token})).status_code == 204
    assert (await client.post("/auth/verify-email", json={"token": token})).status_code == 400


async def test_expired_verification_link_is_rejected(
    client: AsyncClient, outbox: Outbox, db: AsyncSession
) -> None:
    await sign_up(client, "ana@example.com")
    await db.execute(update(EmailToken).values(expires_at=datetime.now(UTC) - timedelta(minutes=1)))
    await db.commit()

    response = await client.post("/auth/verify-email", json={"token": outbox.last_token()})

    assert response.status_code == 400


async def test_signing_up_again_while_unverified_replaces_password_and_link(
    client: AsyncClient, outbox: Outbox
) -> None:
    await sign_up(client, "ana@example.com", "first password!!")
    first_link = outbox.last_token()
    await sign_up(client, "ana@example.com", "second password!!")

    assert (await client.post("/auth/verify-email", json={"token": first_link})).status_code == 400
    assert (
        await client.post("/auth/verify-email", json={"token": outbox.last_token()})
    ).status_code == 204
    assert (await sign_in(client, "ana@example.com", "first password!!")).status_code == 401
    assert (await sign_in(client, "ana@example.com", "second password!!")).status_code == 204


async def test_signing_up_with_a_taken_email_changes_nothing(
    client: AsyncClient, outbox: Outbox, account: Account
) -> None:
    await sign_up(client, account.email, "attacker password")

    assert "already has an account" in outbox.messages[-1].body
    assert (await sign_in(client, account.email, "attacker password")).status_code == 401
    assert (await sign_in(client, account.email, TEST_PASSWORD)).status_code == 204


async def test_sign_in_and_sign_out(client: AsyncClient, account: Account) -> None:
    response = await sign_in(client, account.email.upper(), TEST_PASSWORD)
    assert response.status_code == 204
    assert "httponly" in response.headers["set-cookie"].lower()
    assert (await client.get("/auth/current-account")).status_code == 200

    assert (await client.post("/auth/sign-out")).status_code == 204
    assert (await client.get("/auth/current-account")).status_code == 401


async def test_wrong_password_and_unknown_email_look_the_same(
    client: AsyncClient, account: Account
) -> None:
    wrong_password = await sign_in(client, account.email, "not the password")
    unknown_email = await sign_in(client, "nobody@example.com", "not the password")

    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()


async def test_guests_get_401(client: AsyncClient) -> None:
    assert (await client.get("/auth/current-account")).status_code == 401


async def test_expired_session_is_rejected(signed_in_client: AsyncClient, db: AsyncSession) -> None:
    await db.execute(
        update(AccountSession).values(expires_at=datetime.now(UTC) - timedelta(minutes=1))
    )
    await db.commit()

    assert (await signed_in_client.get("/auth/current-account")).status_code == 401


async def test_session_is_extended_while_in_use(
    signed_in_client: AsyncClient, db: AsyncSession, account: Account
) -> None:
    """Scoped to this Account: the `test` branch may hold committed sessions from other runs."""
    two_days_ago = datetime.now(UTC) - timedelta(days=2)
    await db.execute(
        update(AccountSession)
        .where(AccountSession.account_id == account.id)
        .values(last_used_at=two_days_ago, expires_at=two_days_ago + timedelta(days=30))
    )
    await db.commit()

    response = await signed_in_client.get("/auth/current-account")

    assert response.status_code == 200
    assert SESSION_COOKIE in response.headers["set-cookie"]
    session = await db.scalar(
        select(AccountSession)
        .where(AccountSession.account_id == account.id)
        .execution_options(populate_existing=True)
    )
    assert session is not None
    assert session.expires_at > datetime.now(UTC) + timedelta(days=29)


async def test_writes_from_other_sites_are_rejected(client: AsyncClient) -> None:
    response = await client.post(
        "/auth/sign-in",
        json={"email": "ana@example.com", "password": "whatever"},
        headers={"Origin": "https://evil.example"},
    )

    assert response.status_code == 403
