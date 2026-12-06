"""Server-side sessions in an httpOnly cookie (ADR 0003), and the `current_account` dependency."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from ladderlab_api.auth.models import Account, AccountSession
from ladderlab_api.auth.tokens import hash_token, new_token
from ladderlab_api.config import get_settings
from ladderlab_api.db import DbSession

SESSION_COOKIE = "ladderlab_session"
SESSION_LIFETIME = timedelta(days=30)
RENEW_AFTER = timedelta(days=1)
"""A session is extended at most once a day, so most requests don't write to the database."""


async def start_session(db: AsyncSession, account_id: uuid.UUID) -> str:
    """Add a session for the Account and return its token. The caller commits."""
    token = new_token()
    now = datetime.now(UTC)
    db.add(
        AccountSession(
            token_hash=hash_token(token),
            account_id=account_id,
            created_at=now,
            last_used_at=now,
            expires_at=now + SESSION_LIFETIME,
        )
    )
    return token


async def end_session(db: AsyncSession, token: str) -> None:
    await db.execute(delete(AccountSession).where(AccountSession.token_hash == hash_token(token)))


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=int(SESSION_LIFETIME.total_seconds()),
        path="/",
        httponly=True,
        secure=get_settings().session_cookie_secure,
        samesite="lax",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        SESSION_COOKIE,
        path="/",
        httponly=True,
        secure=get_settings().session_cookie_secure,
        samesite="lax",
    )


async def current_account(request: Request, response: Response, db: DbSession) -> Account:
    """Resolve the signed-in Account from the session cookie, or answer 401."""
    not_signed_in = HTTPException(status.HTTP_401_UNAUTHORIZED, "Not signed in.")
    token = request.cookies.get(SESSION_COOKIE)
    if token is None:
        raise not_signed_in

    now = datetime.now(UTC)
    row = (
        await db.execute(
            select(AccountSession, Account)
            .join(Account, Account.id == AccountSession.account_id)
            .where(AccountSession.token_hash == hash_token(token), AccountSession.expires_at > now)
        )
    ).one_or_none()
    if row is None:
        raise not_signed_in

    session, account = row.tuple()
    if now - session.last_used_at > RENEW_AFTER:
        session.last_used_at = now
        session.expires_at = now + SESSION_LIFETIME
        await db.commit()
        set_session_cookie(response, token)
    return account


CurrentAccount = Annotated[Account, Depends(current_account)]
