"""Bind the single local learning profile to one durable existing user."""

import sqlalchemy as sa

from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "local_profiles",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False, server_default="1"),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.CheckConstraint("id = 1", name="ck_local_profile_singleton"),
    )
    profiles = sa.table("local_profiles", sa.column("id"), sa.column("user_id"))
    users = sa.table("users", sa.column("id"))
    # Keep every legacy user and every owned record. A previously unordered
    # first-user query had no durable identity; lowest id preserves the normal
    # existing SQLite first-profile behavior deterministically.
    op.execute(
        profiles.insert().from_select(
            ["id", "user_id"], sa.select(sa.literal(1), users.c.id).order_by(users.c.id).limit(1)
        )
    )


def downgrade() -> None:
    op.drop_table("local_profiles")
