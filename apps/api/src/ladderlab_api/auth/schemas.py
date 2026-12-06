"""Request and response bodies. They also become the frontend types and Zod schemas (ADR 0002)."""

import uuid

from pydantic import BaseModel, EmailStr, Field

PASSWORD_MIN_LENGTH = 10
PASSWORD_MAX_LENGTH = 128


class SignUpRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)
    display_name: str | None = Field(default=None, max_length=100)


class SignInRequest(BaseModel):
    """No minimum length: a wrong password should get the same answer as any other."""

    email: EmailStr
    password: str = Field(max_length=PASSWORD_MAX_LENGTH)


class VerifyEmailRequest(BaseModel):
    token: str = Field(max_length=200)


class CurrentAccountResponse(BaseModel):
    id: uuid.UUID
    email: str
    display_name: str
    is_author: bool
    is_admin: bool
