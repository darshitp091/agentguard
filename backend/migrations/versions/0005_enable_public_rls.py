"""Enable row-level security on application and migration tables.

Revision ID: 0005_enable_public_rls
Revises: 0004_supabase_auth_identity
Create Date: 2026-12-02
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0005_enable_public_rls"
down_revision: str | None = "0004_supabase_auth_identity"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = (
    "workspaces",
    "users",
    "workspace_memberships",
    "workflows",
    "tasks",
    "log_entries",
    "alerts",
    "job_runs",
    "workspace_billing",
    "stripe_webhook_events",
    "alembic_version",
)


def upgrade() -> None:
    for table in TABLES:
        op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    for table in reversed(TABLES):
        op.execute(f"ALTER TABLE public.{table} DISABLE ROW LEVEL SECURITY")
