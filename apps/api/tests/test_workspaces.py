import uuid
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from ladderlab_api.workspaces.models import SavedWorkspace
from ladderlab_api.workspaces.schemas import DOCUMENT_MAX_BYTES
from tests.conftest import create_account

WIRED: dict[str, Any] = {
    "version": 1,
    "components": [
        {"id": "PS1", "model": "power-supply-24v", "position": {"x": 40, "y": 80}},
        {"id": "H1", "model": "lamp", "position": {"x": 300, "y": 120}},
    ],
    "wires": [
        {
            "id": "W1",
            "from": {"component": "PS1", "port": "+24V"},
            "to": {"component": "H1", "port": "X1"},
        }
    ],
}


async def create(client: AsyncClient, name: str, document: dict[str, Any] | None = None) -> str:
    body: dict[str, Any] = {"name": name}
    if document is not None:
        body["document"] = document
    response = await client.post("/workspaces", json=body)
    assert response.status_code == 201
    return response.json()["id"]


@pytest.fixture
async def strangers_workspace(db: AsyncSession) -> str:
    """A Workspace of another Account, which the signed-in Learner must not reach."""
    stranger = await create_account(db, "stranger@example.com")
    workspace = SavedWorkspace(owner_id=stranger.id, name="Not yours", document=WIRED)
    db.add(workspace)
    await db.commit()
    return str(workspace.id)


async def test_a_created_workspace_can_be_read_back(signed_in_client: AsyncClient) -> None:
    workspace_id = await create(signed_in_client, "Lamp circuit", WIRED)

    read = await signed_in_client.get(f"/workspaces/{workspace_id}")

    assert read.status_code == 200
    assert read.json()["name"] == "Lamp circuit"
    assert read.json()["document"] == WIRED


async def test_a_workspace_created_without_a_document_starts_empty(
    signed_in_client: AsyncClient,
) -> None:
    workspace_id = await create(signed_in_client, "  Fresh  ")

    read = (await signed_in_client.get(f"/workspaces/{workspace_id}")).json()

    assert read["name"] == "Fresh"
    assert read["document"] == {"version": 1, "components": [], "wires": []}


async def test_the_list_holds_only_own_workspaces_most_recently_changed_first(
    signed_in_client: AsyncClient, strangers_workspace: str
) -> None:
    first = await create(signed_in_client, "First")
    second = await create(signed_in_client, "Second")
    await signed_in_client.patch(f"/workspaces/{first}", json={"name": "First, renamed"})

    listed = (await signed_in_client.get("/workspaces")).json()

    assert [(w["id"], w["name"]) for w in listed] == [
        (first, "First, renamed"),
        (second, "Second"),
    ]
    assert "document" not in listed[0]


async def test_rename_and_save_a_document_separately(signed_in_client: AsyncClient) -> None:
    workspace_id = await create(signed_in_client, "Draft")

    renamed = await signed_in_client.patch(f"/workspaces/{workspace_id}", json={"name": "Final"})
    saved = await signed_in_client.patch(f"/workspaces/{workspace_id}", json={"document": WIRED})

    assert renamed.status_code == 200
    assert saved.status_code == 200
    read = (await signed_in_client.get(f"/workspaces/{workspace_id}")).json()
    assert read["name"] == "Final"
    assert read["document"] == WIRED
    assert read["updated_at"] > read["created_at"]


async def test_a_deleted_workspace_is_gone(signed_in_client: AsyncClient) -> None:
    workspace_id = await create(signed_in_client, "Scrap")

    deleted = await signed_in_client.delete(f"/workspaces/{workspace_id}")

    assert deleted.status_code == 204
    assert (await signed_in_client.get(f"/workspaces/{workspace_id}")).status_code == 404
    assert (await signed_in_client.get("/workspaces")).json() == []


async def test_another_accounts_workspace_cant_be_read_changed_or_deleted(
    signed_in_client: AsyncClient, strangers_workspace: str
) -> None:
    url = f"/workspaces/{strangers_workspace}"

    assert (await signed_in_client.get(url)).status_code == 404
    assert (await signed_in_client.patch(url, json={"name": "Mine now"})).status_code == 404
    assert (await signed_in_client.patch(url, json={"document": WIRED})).status_code == 404
    assert (await signed_in_client.delete(url)).status_code == 404


async def test_strangers_workspace_is_untouched_by_attempts(
    signed_in_client: AsyncClient, strangers_workspace: str, db: AsyncSession
) -> None:
    url = f"/workspaces/{strangers_workspace}"
    await signed_in_client.patch(url, json={"name": "Mine now", "document": {"version": 1}})
    await signed_in_client.delete(url)

    workspace = await db.get(SavedWorkspace, uuid.UUID(strangers_workspace), populate_existing=True)

    assert workspace is not None
    assert workspace.name == "Not yours"
    assert workspace.document == WIRED


async def test_a_guest_reaches_no_workspaces(client: AsyncClient) -> None:
    assert (await client.get("/workspaces")).status_code == 401
    assert (await client.post("/workspaces", json={"name": "Mine"})).status_code == 401


async def test_an_unknown_id_is_not_found(signed_in_client: AsyncClient) -> None:
    url = "/workspaces/00000000-0000-0000-0000-000000000000"
    assert (await signed_in_client.get(url)).status_code == 404


@pytest.mark.parametrize(
    "document",
    [
        {"components": [], "wires": []},
        {"version": "1"},
        {"version": 1.5},
        {"version": True},
        [{"version": 1}],
        "{}",
    ],
    ids=["no-version", "string-version", "float-version", "bool-version", "array", "string"],
)
async def test_a_document_that_isnt_an_object_with_an_integer_version_is_rejected(
    signed_in_client: AsyncClient, document: Any
) -> None:
    created = await signed_in_client.post("/workspaces", json={"name": "Bad", "document": document})
    workspace_id = await create(signed_in_client, "Good")
    updated = await signed_in_client.patch(
        f"/workspaces/{workspace_id}", json={"document": document}
    )

    assert created.status_code == 422
    assert updated.status_code == 422


async def test_the_engine_decides_the_contents_not_the_api(signed_in_client: AsyncClient) -> None:
    """ADR 0009: a document the engine would reject is still stored."""
    document = {"version": 1, "components": [{"model": "retired-model"}]}

    workspace_id = await create(signed_in_client, "Odd", document)

    read = (await signed_in_client.get(f"/workspaces/{workspace_id}")).json()
    assert read["document"] == document


async def test_a_document_over_the_size_cap_is_rejected(signed_in_client: AsyncClient) -> None:
    padding = "x" * DOCUMENT_MAX_BYTES
    workspace_id = await create(signed_in_client, "Big")

    response = await signed_in_client.patch(
        f"/workspaces/{workspace_id}", json={"document": {"version": 1, "notes": padding}}
    )

    assert response.status_code == 422


@pytest.mark.parametrize("name", ["", "   ", "x" * 101])
async def test_a_name_must_be_1_to_100_characters(signed_in_client: AsyncClient, name: str) -> None:
    response = await signed_in_client.post("/workspaces", json={"name": name})

    assert response.status_code == 422
