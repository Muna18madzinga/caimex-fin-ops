"""Create the usage ledger and investigation history."""

from alembic import op
import sqlalchemy as sa

revision = "0001_finops"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "usage",
        sa.Column("id", sa.String(120), primary_key=True),
        sa.Column("date", sa.String(10), nullable=False),
        sa.Column("month", sa.String(7), nullable=False),
        sa.Column("workloadId", sa.String(80), nullable=False),
        sa.Column("department", sa.String(80), nullable=False),
        sa.Column("project", sa.String(120), nullable=False),
        sa.Column("provider", sa.String(80), nullable=False),
        sa.Column("model", sa.String(80), nullable=False),
        sa.Column("requests", sa.BigInteger(), nullable=False),
        sa.Column("inputTokens", sa.BigInteger(), nullable=False),
        sa.Column("cachedInputTokens", sa.BigInteger(), nullable=False),
        sa.Column("outputTokens", sa.BigInteger(), nullable=False),
        sa.Column("reasoningTokens", sa.BigInteger(), nullable=False),
        sa.Column("costInput", sa.Numeric(24, 8), nullable=False),
        sa.Column("costCached", sa.Numeric(24, 8), nullable=False),
        sa.Column("costOutput", sa.Numeric(24, 8), nullable=False),
        sa.Column("costReasoning", sa.Numeric(24, 8), nullable=False),
        sa.Column("cost", sa.Numeric(24, 8), nullable=False),
        sa.Column("tasks", sa.BigInteger(), nullable=False),
        sa.Column("errors", sa.BigInteger(), nullable=False),
        sa.Column("p50LatencyMs", sa.BigInteger(), nullable=False),
        sa.Column("synthetic", sa.Boolean(), nullable=False),
        sa.CheckConstraint("requests >= tasks AND requests >= errors AND requests >= 0"),
        sa.CheckConstraint(
            '"inputTokens" >= 0 AND "cachedInputTokens" >= 0 AND "outputTokens" >= 0 '
            'AND "reasoningTokens" >= 0'
        ),
    )
    for name in ("date", "month", "department", "provider", "model"):
        op.create_index(f"ix_usage_{name}", "usage", [name])
    op.create_index("usage_workload_date", "usage", ["workloadId", "date"])
    op.create_table(
        "investigations",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("month", sa.String(7), nullable=False),
        sa.Column("prompt", sa.String(2000), nullable=False),
        sa.Column("created_at", sa.String(40), nullable=False),
        sa.Column("report", sa.JSON(), nullable=False),
    )
    op.create_index("ix_investigations_month", "investigations", ["month"])
    op.create_index("ix_investigations_created_at", "investigations", ["created_at"])


def downgrade():
    op.drop_table("investigations")
    op.drop_table("usage")
