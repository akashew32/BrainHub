"""Run the real additive migration against a populated SQLite backup only."""

import hashlib
import sqlite3
from datetime import datetime
from pathlib import Path

from alembic.config import Config
from sqlalchemy import create_engine, inspect, select
from sqlalchemy.orm import Session

from alembic import command
from app.core.config import get_settings
from app.db.base import (
    LocalProfile,
    RoadmapAssessmentSession,
    RoadmapBookmark,
    RoadmapLessonNote,
    RoadmapTopicProgress,
    User,
)

NOW = datetime(2026, 11, 14, 9)
BACKEND = Path(__file__).resolve().parents[1]


def migration(monkeypatch, path, target, *, downgrade=False):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{path.as_posix()}")
    get_settings.cache_clear()
    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "alembic"))
    (command.downgrade if downgrade else command.upgrade)(config, target)


def owned_rows(path):
    with sqlite3.connect(path) as db:
        tables = [
            row[0]
            for row in db.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT IN ('alembic_version','roadmap_lesson_notes') ORDER BY name"
            )
        ]
        return {
            table: list(
                db.execute('SELECT * FROM "' + table.replace('"', '""') + '" ORDER BY rowid')
            )
            for table in tables
        }


def test_real_0011_upgrade_on_populated_backup_preserves_every_prior_row_and_source(
    monkeypatch, tmp_path
):
    source = tmp_path / "populated-0010.sqlite3"
    backup = tmp_path / "backup-for-0011.sqlite3"
    try:
        migration(monkeypatch, source, "0010")
        engine = create_engine(f"sqlite:///{source.as_posix()}")
        with Session(engine) as db:
            db.add_all(
                [
                    User(id=7, name="Canonical owner", created_at=NOW),
                    User(id=23, name="Other owner", created_at=NOW),
                ]
            )
            db.commit()
            db.add(LocalProfile(id=1, user_id=7))
            db.add(
                RoadmapBookmark(
                    user_id=23,
                    roadmap_slug="probability",
                    topic_slug="sum-and-product-rules",
                    bookmarked=False,
                    revision=6,
                    updated_at=NOW,
                )
            )
            db.add(
                RoadmapTopicProgress(
                    user_id=7,
                    roadmap_slug="calculus",
                    topic_slug="one-sided-limits",
                    quiz_score=88,
                    quiz_attempts=2,
                    mastery_version=1,
                    independent_score=75,
                    time_spent_seconds=91,
                    last_viewed_at=NOW,
                )
            )
            db.add(
                RoadmapAssessmentSession(
                    id="preserved-frozen",
                    user_id=7,
                    roadmap_slug="probability",
                    mode="practice",
                    question_ids=["original"],
                    question_snapshot={"private": "KEEP_FROZEN"},
                    draft={"answers": [{"question_id": "original", "answer": "1/("}]},
                    hint_usage={},
                    started_at=NOW,
                    expires_at=NOW,
                )
            )
            db.commit()
        engine.dispose()
        before = owned_rows(source)
        source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
        with sqlite3.connect(source) as original, sqlite3.connect(backup) as target:
            original.backup(target)
        assert owned_rows(backup) == before
        migration(monkeypatch, backup, "head")
        assert owned_rows(backup) == before
        upgraded = create_engine(f"sqlite:///{backup.as_posix()}")
        try:
            inspector = inspect(upgraded)
            assert "roadmap_lesson_notes" in inspector.get_table_names()
            assert any(
                row["column_names"] == ["user_id", "roadmap_slug", "topic_slug"]
                for row in inspector.get_unique_constraints("roadmap_lesson_notes")
            )
            assert {
                row["name"] for row in inspector.get_check_constraints("roadmap_lesson_notes")
            } == {"ck_lesson_note_text_length", "ck_lesson_note_revision"}
            with Session(upgraded) as db:
                assert list(db.scalars(select(RoadmapLessonNote))) == []
        finally:
            upgraded.dispose()
        with sqlite3.connect(backup) as db:
            assert db.execute("SELECT version_num FROM alembic_version").fetchone() == ("0011",)
        migration(monkeypatch, backup, "0010", downgrade=True)
        assert owned_rows(backup) == before
        with sqlite3.connect(backup) as db:
            assert (
                db.execute(
                    "SELECT name FROM sqlite_master WHERE name='roadmap_lesson_notes'"
                ).fetchall()
                == []
            )
        assert hashlib.sha256(source.read_bytes()).hexdigest() == source_hash
    finally:
        get_settings.cache_clear()
