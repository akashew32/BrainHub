"""Add optional durable lesson notes without rewriting existing owned records."""

import sqlalchemy as sa

from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "roadmap_lesson_notes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("roadmap_slug", sa.String(80), nullable=False),
        sa.Column("topic_slug", sa.String(160), nullable=False),
        sa.Column("text", sa.Text(), nullable=False, server_default=""),
        sa.Column("revision", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.UniqueConstraint(
            "user_id", "roadmap_slug", "topic_slug", name="uq_lesson_note_owner_topic"
        ),
        sa.CheckConstraint("length(text) <= 4000", name="ck_lesson_note_text_length"),
        sa.CheckConstraint(
            "revision >= 1 AND revision <= 2147483647", name="ck_lesson_note_revision"
        ),
    )
    op.create_index("ix_roadmap_lesson_notes_user_id", "roadmap_lesson_notes", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_roadmap_lesson_notes_user_id", table_name="roadmap_lesson_notes")
    op.drop_table("roadmap_lesson_notes")
