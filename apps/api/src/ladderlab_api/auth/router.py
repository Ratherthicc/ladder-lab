"""Sign-up, email verification, sign-in and sign-out."""

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, HTTPException, Request, Response, status
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from ladderlab_api.auth.email import (
    EmailSender,
    EmailSenderDep,
    already_registered_email,
    verification_email,
)
from ladderlab_api.auth.models import (
    Account,
    EmailToken,
    EmailTokenPurpose,
    PasswordLogin,
)
from ladderlab_api.auth.passwords import (
    hash_password,
    spend_verification_time,
    verify_password,
)
from ladderlab_api.auth.schemas import (
    CurrentAccountResponse,
    SignInRequest,
    SignUpRequest,
    VerifyEmailRequest,
)
from ladderlab_api.auth.sessions import (
    SESSION_COOKIE,
    CurrentAccount,
    clear_session_cookie,
    end_session,
    set_session_cookie,
    start_session,
)
from ladderlab_api.auth.tokens import hash_token, new_token
from ladderlab_api.db import DbSession

VERIFY_LINK_LIFETIME = timedelta(hours=24)


class ErrorResponse(BaseModel):
    """FastAPI's shape for HTTPException, declared so the frontend gets a type for it."""

    detail: str


router = APIRouter(prefix="/auth", tags=["auth"])


def normalize_email(email: str) -> str:
    return email.strip().lower()


async def send_verification_link(db: AsyncSession, emails: EmailSender, account: Account) -> None:
    """Replace any unused verification link with a new one, commit, then email it."""
    await db.execute(
        delete(EmailToken).where(
            EmailToken.account_id == account.id,
            EmailToken.purpose == EmailTokenPurpose.VERIFY,
            EmailToken.used_at.is_(None),
        )
    )
    token = new_token()
    db.add(
        EmailToken(
            token_hash=hash_token(token),
            account_id=account.id,
            purpose=EmailTokenPurpose.VERIFY,
            expires_at=datetime.now(UTC) + VERIFY_LINK_LIFETIME,
        )
    )
    await db.commit()
    await emails.send(verification_email(account.email, token))


@router.post("/sign-up", status_code=status.HTTP_204_NO_CONTENT, operation_id="signUp")
async def sign_up(body: SignUpRequest, db: DbSession, emails: EmailSenderDep) -> None:
    """Always answers the same way, so sign-up can't be used to find out which emails have Accounts.

    An unverified Account has no proven owner yet, so signing up again replaces its password and
    invalidates the old link.
    """
    email = normalize_email(body.email)
    display_name = (body.display_name or "").strip() or email.split("@")[0]

    account = await db.scalar(select(Account).where(Account.email == email))
    if account is not None and account.email_verified_at is not None:
        await emails.send(already_registered_email(email))
        return

    password_hash = await hash_password(body.password)
    if account is None:
        account = Account(email=email, display_name=display_name)
        db.add(account)
        await db.flush()
        db.add(PasswordLogin(account_id=account.id, password_hash=password_hash))
    else:
        account.display_name = display_name
        login = await db.get(PasswordLogin, account.id)
        if login is None:
            db.add(PasswordLogin(account_id=account.id, password_hash=password_hash))
        else:
            login.password_hash = password_hash
            login.updated_at = datetime.now(UTC)

    await send_verification_link(db, emails, account)


@router.post(
    "/verify-email",
    status_code=status.HTTP_204_NO_CONTENT,
    operation_id="verifyEmail",
    responses={400: {"model": ErrorResponse}},
)
async def verify_email(body: VerifyEmailRequest, response: Response, db: DbSession) -> None:
    """Verify the email and sign in, since following the link proves who they are."""
    now = datetime.now(UTC)
    email_token = await db.scalar(
        select(EmailToken)
        .where(
            EmailToken.token_hash == hash_token(body.token),
            EmailToken.purpose == EmailTokenPurpose.VERIFY,
            EmailToken.used_at.is_(None),
            EmailToken.expires_at > now,
        )
        .with_for_update()
    )
    if email_token is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This link is invalid or has expired.")

    email_token.used_at = now
    account = await db.get_one(Account, email_token.account_id)
    if account.email_verified_at is None:
        account.email_verified_at = now
    token = await start_session(db, account.id)
    await db.commit()
    set_session_cookie(response, token)


@router.post(
    "/sign-in",
    status_code=status.HTTP_204_NO_CONTENT,
    operation_id="signIn",
    responses={401: {"model": ErrorResponse}, 403: {"model": ErrorResponse}},
)
async def sign_in(
    body: SignInRequest, response: Response, db: DbSession, emails: EmailSenderDep
) -> None:
    wrong_credentials = HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password.")
    row = (
        await db.execute(
            select(Account, PasswordLogin)
            .join(PasswordLogin, PasswordLogin.account_id == Account.id)
            .where(Account.email == normalize_email(body.email))
        )
    ).one_or_none()
    if row is None:
        await spend_verification_time(body.password)
        raise wrong_credentials

    account, login = row.tuple()
    matches, updated_hash = await verify_password(body.password, login.password_hash)
    if not matches:
        raise wrong_credentials
    if updated_hash is not None:
        login.password_hash = updated_hash

    if account.email_verified_at is None:
        await send_verification_link(db, emails, account)
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "Verify your email first. We've sent you a new link."
        )

    token = await start_session(db, account.id)
    await db.commit()
    set_session_cookie(response, token)


@router.post("/sign-out", status_code=status.HTTP_204_NO_CONTENT, operation_id="signOut")
async def sign_out(request: Request, response: Response, db: DbSession) -> None:
    token = request.cookies.get(SESSION_COOKIE)
    if token is not None:
        await end_session(db, token)
        await db.commit()
    clear_session_cookie(response)


@router.get(
    "/current-account",
    operation_id="getCurrentAccount",
    responses={401: {"model": ErrorResponse}},
)
async def get_current_account(account: CurrentAccount) -> CurrentAccountResponse:
    return CurrentAccountResponse.model_validate(account, from_attributes=True)
