"""Add organisation and user identities and tenant keys."""

from alembic import op
import sqlalchemy as sa

revision = "0003_identity"
down_revision = "0002_governance"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "organizations",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("name", sa.String(160), nullable=False),
    )
    op.create_table(
        "users",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("organization_id", sa.String(36), nullable=False),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("password_hash", sa.String(200), nullable=False),
        sa.Column("role", sa.String(40), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"]),
        sa.UniqueConstraint("email", name="uq_users_email"),
    )
    op.create_index("ix_users_organization_id", "users", ["organization_id"])
    op.create_index("ix_users_email", "users", ["email"])
    op.bulk_insert(
        sa.table("organizations", sa.column("id", sa.String), sa.column("name", sa.String)),
        [{"id": "demo", "name": "Nexus Enterprises Demo"}],
    )
    for table in ("usage", "investigations", "proposal_decisions", "governance_events", "budget_overrides"):
        op.add_column(table, sa.Column("organization_id", sa.String(36), nullable=False, server_default="demo"))
        op.create_index(f"ix_{table}_organization_id", table, ["organization_id"])


def downgrade():
    for table in ("budget_overrides", "governance_events", "proposal_decisions", "investigations", "usage"):
        op.drop_index(f"ix_{table}_organization_id", table_name=table)
        op.drop_column(table, "organization_id")
    op.drop_table("users")
    op.drop_table("organizations")
