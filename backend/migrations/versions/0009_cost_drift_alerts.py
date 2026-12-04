"""Add idempotency fingerprints for scheduled cost-drift alerts.

Revision ID: 0009_cost_drift_alerts
Revises: 0008_workspace_team
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0009_cost_drift_alerts"
down_revision: str | None = "0008_workspace_team"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "alerts",
        sa.Column("source_fingerprint", sa.String(length=64), nullable=True),
    )
    op.create_unique_constraint(
        "uq_alerts_source_fingerprint",
        "alerts",
        ["source_fingerprint"],
    )


def downgrade() -> None:
    op.drop_constraint("uq_alerts_source_fingerprint", "alerts", type_="unique")
    op.drop_column("alerts", "source_fingerprint")
