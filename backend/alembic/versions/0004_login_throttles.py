"""Persist shared login failure counts across API workers."""

from alembic import op
import sqlalchemy as sa

revision = "0004_login_throttles"
down_revision = "0003_identity"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "login_throttles",
        sa.Column("key", sa.String(64), primary_key=True),
        sa.Column("window_started", sa.Integer(), nullable=False),
        sa.Column("failures", sa.Integer(), nullable=False),
        sa.Column("last_attempt", sa.Integer(), nullable=False),
    )
    op.create_index("ix_login_throttles_last_attempt", "login_throttles", ["last_attempt"])


def downgrade():
    op.drop_index("ix_login_throttles_last_attempt", table_name="login_throttles")
    op.drop_table("login_throttles")
