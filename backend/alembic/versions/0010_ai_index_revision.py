"""Add a monotonic revision for in-flight tribute indexing.

Revision ID: 0010_ai_index_revision
Revises: 0009_expand_tribute_type
"""

from alembic import op
import sqlalchemy as sa

revision = "0010_ai_index_revision"
down_revision = "0009_expand_tribute_type"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "tributes", sa.Column("ai_index_revision", sa.BigInteger(), nullable=False, server_default="0")
    )


def downgrade() -> None:
    op.drop_column("tributes", "ai_index_revision")
