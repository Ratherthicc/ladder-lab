"""A Learner's own saved Workspaces. Anyone else's answer 404, so their ids reveal nothing."""

import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ladderlab_api.auth.models import Account
from ladderlab_api.auth.router import ErrorResponse
from ladderlab_api.auth.sessions import CurrentAccount
from ladderlab_api.db import DbSession
from ladderlab_api.workspaces.models import SavedWorkspace
from ladderlab_api.workspaces.schemas import (
    CreateWorkspaceRequest,
    UpdateWorkspaceRequest,
    WorkspaceResponse,
    WorkspaceSummary,
)

router = APIRouter(
    prefix="/workspaces",
    tags=["workspaces"],
    responses={401: {"model": ErrorResponse}},
)

not_found: dict[int | str, dict[str, Any]] = {404: {"model": ErrorResponse}}


async def own_workspace(db: AsyncSession, account: Account, id: uuid.UUID) -> SavedWorkspace:
    workspace = await db.scalar(
        select(SavedWorkspace).where(SavedWorkspace.id == id, SavedWorkspace.owner_id == account.id)
    )
    if workspace is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workspace not found.")
    return workspace


def to_response(workspace: SavedWorkspace) -> WorkspaceResponse:
    return WorkspaceResponse.model_validate(workspace, from_attributes=True)


@router.get("", operation_id="listWorkspaces")
async def list_workspaces(account: CurrentAccount, db: DbSession) -> list[WorkspaceSummary]:
    """Most recently changed first, without documents, so the list stays small."""
    rows = await db.execute(
        select(
            SavedWorkspace.id,
            SavedWorkspace.name,
            SavedWorkspace.created_at,
            SavedWorkspace.updated_at,
        )
        .where(SavedWorkspace.owner_id == account.id)
        .order_by(SavedWorkspace.updated_at.desc(), SavedWorkspace.id)
    )
    return [WorkspaceSummary.model_validate(row, from_attributes=True) for row in rows]


@router.post("", status_code=status.HTTP_201_CREATED, operation_id="createWorkspace")
async def create_workspace(
    body: CreateWorkspaceRequest, account: CurrentAccount, db: DbSession
) -> WorkspaceResponse:
    workspace = SavedWorkspace(owner_id=account.id, name=body.name, document=body.document)
    db.add(workspace)
    await db.commit()
    return to_response(workspace)


@router.get("/{workspace_id}", operation_id="getWorkspace", responses=not_found)
async def get_workspace(
    workspace_id: uuid.UUID, account: CurrentAccount, db: DbSession
) -> WorkspaceResponse:
    return to_response(await own_workspace(db, account, workspace_id))


@router.patch("/{workspace_id}", operation_id="updateWorkspace", responses=not_found)
async def update_workspace(
    workspace_id: uuid.UUID, body: UpdateWorkspaceRequest, account: CurrentAccount, db: DbSession
) -> WorkspaceResponse:
    workspace = await own_workspace(db, account, workspace_id)
    if body.name is not None:
        workspace.name = body.name
    if body.document is not None:
        workspace.document = body.document
    workspace.updated_at = datetime.now(UTC)
    await db.commit()
    return to_response(workspace)


@router.delete(
    "/{workspace_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    operation_id="deleteWorkspace",
    responses=not_found,
)
async def delete_workspace(workspace_id: uuid.UUID, account: CurrentAccount, db: DbSession) -> None:
    await db.delete(await own_workspace(db, account, workspace_id))
    await db.commit()
