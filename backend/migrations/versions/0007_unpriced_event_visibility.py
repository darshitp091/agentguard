"""Mark historical costs unverified and expose missing-cost event counts.

Revision ID: 0007_unpriced_event_visibility
Revises: 0006_workspace_ingest_keys
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007_unpriced_event_visibility"
down_revision: str | None = "0006_workspace_ingest_keys"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "tasks",
        sa.Column("unpriced_event_count", sa.Integer(), nullable=True),
    )
    # Existing totals may include provisional estimates. Their event-level
    # provenance is not reliable enough to certify as complete cost.
    op.execute(
        sa.update(sa.table("tasks", sa.column("status", sa.String()))).values(
            status="needs_pricing"
        )
    )


def downgrade() -> None:
    op.drop_column("tasks", "unpriced_event_count")
