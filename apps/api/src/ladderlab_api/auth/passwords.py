"""Password hashing with Argon2, through pwdlib. Never hand-roll this (ADR 0003).

Argon2 is deliberately slow, CPU-bound work, so it runs in a worker thread: on the event loop it
would stall every other request.
"""

from functools import lru_cache

from anyio import to_thread
from pwdlib import PasswordHash

_hasher = PasswordHash.recommended()


async def hash_password(password: str) -> str:
    return await to_thread.run_sync(_hasher.hash, password)


async def verify_password(password: str, password_hash: str) -> tuple[bool, str | None]:
    """Return whether the password matches, and a new hash if the stored one uses old parameters."""
    return await to_thread.run_sync(_hasher.verify_and_update, password, password_hash)


@lru_cache
def _dummy_hash() -> str:
    return _hasher.hash("not-a-real-password")


async def spend_verification_time(password: str) -> None:
    """Hash anyway when there's no Account, so response time doesn't reveal which emails exist."""
    await to_thread.run_sync(_hasher.verify, password, _dummy_hash())
