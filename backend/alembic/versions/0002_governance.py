"""Persist proposal decisions, sandbox evidence, budgets and audit events."""

import sqlalchemy as sa
from alembic import op

revision = "0002_governance"
down_revision = "0001_finops"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "proposal_decisions",
        sa.Column("proposal_id", sa.String(80), primary_key=True),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("approved_by", sa.String(120)),
        sa.Column("decided_at", sa.DateTime(timezone=True)),
        sa.Column("comment", sa.Text()),
        sa.Column("executed_at", sa.DateTime(timezone=True)),
        sa.Column("verified_at", sa.DateTime(timezone=True)),
        sa.Column("replay", sa.JSON()),
    )
    op.create_table(
        "governance_events",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("proposal_id", sa.String(80), sa.ForeignKey("proposal_decisions.proposal_id")),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("kind", sa.String(24), nullable=False),
        sa.Column("actor", sa.String(120), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("detail", sa.Text(), nullable=False),
    )
    op.create_table(
        "budget_overrides",
        sa.Column("key", sa.String(100), primary_key=True),
        sa.Column("value", sa.Numeric(18, 2), nullable=False),
    )


def downgrade():
    op.drop_table("budget_overrides")
    op.drop_table("governance_events")
    op.drop_table("proposal_decisions")
