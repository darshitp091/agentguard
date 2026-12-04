"""Add revocable workspace-scoped ingestion keys.

Revision ID: 0006_workspace_ingest_keys
Revises: 0005_enable_public_rls
Create Date: 2026-12-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006_workspace_ingest_keys"
down_revision: str | None = "0005_enable_public_rls"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "workspace_ingest_keys",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("key_prefix", sa.String(length=24), nullable=False),
        sa.Column("key_hash", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["workspaces.id"],
            name="fk_workspace_ingest_keys_workspace_id_workspaces",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_workspace_ingest_keys"),
        sa.UniqueConstraint("key_hash", name="uq_workspace_ingest_keys_key_hash"),
    )
    op.create_index(
        "ix_workspace_ingest_keys_workspace_created",
        "workspace_ingest_keys",
        ["workspace_id", "created_at"],
    )
    op.execute("ALTER TABLE public.workspace_ingest_keys ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index(
        "ix_workspace_ingest_keys_workspace_created",
        table_name="workspace_ingest_keys",
    )
    op.drop_table("workspace_ingest_keys")
