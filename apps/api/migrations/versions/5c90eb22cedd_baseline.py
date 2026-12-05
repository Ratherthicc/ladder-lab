"""baseline

Revision ID: 5c90eb22cedd
Revises:
Create Date: 2026-12-05 04:17:26.922640

"""

from collections.abc import Sequence

# revision identifiers, used by Alembic.
revision: str = "5c90eb22cedd"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
