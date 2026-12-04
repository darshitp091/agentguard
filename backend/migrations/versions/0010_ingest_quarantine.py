"""Add a payload-free quarantine for malformed uploaded events.

Revision ID: 0010_ingest_quarantine
Revises: 0009_cost_drift_alerts
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010_ingest_quarantine"
down_revision: str | None = "0009_cost_drift_alerts"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ingest_quarantine",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("batch_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("entry_index", sa.Integer(), nullable=False),
        sa.Column("entry_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("error_code", sa.String(length=64), nullable=False),
        sa.Column("reason", sa.String(length=500), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["workspaces.id"],
            name="fk_ingest_quarantine_workspace_id_workspaces",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_ingest_quarantine"),
        sa.UniqueConstraint(
            "workspace_id",
            "batch_fingerprint",
            "entry_index",
            name="uq_ingest_quarantine_workspace_batch_entry",
        ),
    )
    op.create_index(
        "ix_ingest_quarantine_workspace_created",
        "ingest_quarantine",
        ["workspace_id", "created_at"],
    )
    op.execute("ALTER TABLE public.ingest_quarantine ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index(
        "ix_ingest_quarantine_workspace_created",
        table_name="ingest_quarantine",
    )
    op.drop_table("ingest_quarantine")
