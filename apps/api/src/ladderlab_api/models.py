"""Registry of ORM models. Import every model module here so Alembic autogenerate sees it."""

import ladderlab_api.auth.models  # noqa: F401  # pyright: ignore[reportUnusedImport]
import ladderlab_api.workspaces.models  # noqa: F401  # pyright: ignore[reportUnusedImport]
