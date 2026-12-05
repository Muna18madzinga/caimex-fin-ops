"""Make initial administrator setup atomic across API workers."""

import sqlalchemy as sa
from alembic import op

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
