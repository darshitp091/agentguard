"""Rename the external identity column from Clerk to Supabase Auth.

Revision ID: 0004_supabase_auth_identity
Revises: 0003_ingest_attribution
Create Date: 2026-12-01
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0004_supabase_auth_identity"
down_revision: str | None = "0003_ingest_attribution"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("uq_users_clerk_user_id", "users", type_="unique")
    op.alter_column("users", "clerk_user_id", new_column_name="supabase_user_id")
    op.create_unique_constraint("uq_users_supabase_user_id", "users", ["supabase_user_id"])


def downgrade() -> None:
    op.drop_constraint("uq_users_supabase_user_id", "users", type_="unique")
    op.alter_column("users", "supabase_user_id", new_column_name="clerk_user_id")
    op.create_unique_constraint("uq_users_clerk_user_id", "users", ["clerk_user_id"])
