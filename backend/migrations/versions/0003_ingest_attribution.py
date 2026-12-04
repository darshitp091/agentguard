"""Add ingestion and attribution columns plus the tasks external_ref index.

Revision ID: 0003_ingest_attribution
Revises: 0002_workspace_billing
Create Date: 2026-11-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_ingest_attribution"
down_revision: str | None = "0002_workspace_billing"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("tasks", sa.Column("external_ref", sa.String(length=255), nullable=True))
    op.create_index(
        "uq_tasks_workspace_external_ref",
        "tasks",
        ["workspace_id", "external_ref"],
        unique=True,
    )
    op.add_column("log_entries", sa.Column("event_type", sa.String(length=32), nullable=True))
    op.add_column("log_entries", sa.Column("task_ref", sa.String(length=255), nullable=True))
    op.add_column(
        "log_entries", sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.create_index(
        "ix_log_entries_workspace_task_ref",
        "log_entries",
        ["workspace_id", "task_ref"],
    )


def downgrade() -> None:
    op.drop_index("ix_log_entries_workspace_task_ref", table_name="log_entries")
    op.drop_column("log_entries", "occurred_at")
    op.drop_column("log_entries", "task_ref")
    op.drop_column("log_entries", "event_type")
    op.drop_index("uq_tasks_workspace_external_ref", table_name="tasks")
    op.drop_column("tasks", "external_ref")

