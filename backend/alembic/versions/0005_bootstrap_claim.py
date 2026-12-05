"""Make initial administrator setup atomic across API workers."""

from alembic import op
import sqlalchemy as sa

revision = "0005_bootstrap_claim"
down_revision = "0004_login_throttles"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "bootstrap_claims",
        sa.Column("id", sa.Integer(), primary_key=True),
    )


def downgrade():
    op.drop_table("bootstrap_claims")
