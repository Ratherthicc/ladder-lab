"""Request and response bodies for saved Workspaces."""

import json
import uuid
from datetime import datetime
from typing import Annotated, Any

from pydantic import AfterValidator, BaseModel, Field, StringConstraints

DOCUMENT_MAX_BYTES = 256 * 1024
"""Measured on the compact JSON encoding, so whitespace in the request doesn't count."""

WorkspaceName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)
]


def check_document(document: dict[str, Any]) -> dict[str, Any]:
    """Only the envelope is checked here; the browser checks the contents (ADR 0009)."""
    version = document.get("version")
    if not isinstance(version, int) or isinstance(version, bool):
        raise ValueError("A Workspace document needs an integer `version`.")
    size = len(json.dumps(document, separators=(",", ":"), ensure_ascii=False).encode())
    if size > DOCUMENT_MAX_BYTES:
        raise ValueError(f"A Workspace document can be at most {DOCUMENT_MAX_BYTES} bytes.")
    return document


WorkspaceDocument = Annotated[dict[str, Any], AfterValidator(check_document)]


def empty_document() -> dict[str, Any]:
    return {"version": 1, "components": [], "wires": []}


class CreateWorkspaceRequest(BaseModel):
    name: WorkspaceName
    document: WorkspaceDocument = Field(default_factory=empty_document)


class UpdateWorkspaceRequest(BaseModel):
    name: WorkspaceName | None = None
    document: WorkspaceDocument | None = None


class WorkspaceSummary(BaseModel):
    id: uuid.UUID
    name: str
    created_at: datetime
    updated_at: datetime


class WorkspaceResponse(WorkspaceSummary):
    document: dict[str, Any]
