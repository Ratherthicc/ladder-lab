"""Outgoing auth emails. Routes depend on `EmailSender`, so a new provider changes one file."""

from dataclasses import dataclass
from typing import Annotated, Protocol

from fastapi import Depends

from ladderlab_api.config import get_settings


@dataclass(frozen=True)
class EmailMessage:
    to: str
    subject: str
    body: str


class EmailSender(Protocol):
    async def send(self, message: EmailMessage) -> None: ...


class ConsoleEmailSender:
    """Prints emails to the API console. The real provider is chosen at first deployment."""

    async def send(self, message: EmailMessage) -> None:
        print(f"\n--- email to {message.to}: {message.subject} ---\n{message.body}\n", flush=True)


def get_email_sender() -> EmailSender:
    return ConsoleEmailSender()


EmailSenderDep = Annotated[EmailSender, Depends(get_email_sender)]


def verification_email(to: str, token: str) -> EmailMessage:
    link = f"{get_settings().web_origin}/verify-email?token={token}"
    return EmailMessage(
        to=to,
        subject="Verify your LadderLab email",
        body=f"Open this link to verify your email and sign in:\n{link}\n\n"
        "The link works once and expires in 24 hours. "
        "If you didn't sign up for LadderLab, ignore this email.",
    )


def already_registered_email(to: str) -> EmailMessage:
    link = f"{get_settings().web_origin}/sign-in"
    return EmailMessage(
        to=to,
        subject="You already have a LadderLab account",
        body=f"Someone tried to sign up with this email, but it already has an account.\n"
        f"Sign in here: {link}\n\nIf this wasn't you, you can ignore this email.",
    )
