"""Opt-in PostgreSQL migration/CAS checks for durable profile lesson notes."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from threading import Barrier

import pytest
from fastapi import HTTPException
from sqlalchemy import func, select, text
from sqlalchemy.orm import sessionmaker

from app.db.base import LocalProfile, RoadmapBookmark, RoadmapLessonNote, User
from app.services import profile_notes

NOW = datetime(2026, 11, 14, 9)
SUBJECT = "probability"
TOPIC = "sum-and-product-rules"


def test_postgres_0010_to_0011_preserves_populated_owners_and_adds_empty_note_table(postgres_db):
    postgres_db.migrate("0010")
    factory = sessionmaker(postgres_db.engine, autoflush=False, expire_on_commit=False)
    with factory() as db:
        db.add_all(
            [
                User(id=7, name="Canonical", created_at=NOW),
                User(id=23, name="Secondary", created_at=NOW),
            ]
        )
        db.commit()
        db.add(LocalProfile(id=1, user_id=7))
        db.add(
            RoadmapBookmark(
                user_id=23,
                roadmap_slug=SUBJECT,
                topic_slug=TOPIC,
                bookmarked=False,
                revision=6,
                updated_at=NOW,
            )
        )
        db.commit()
        before = list(db.execute(select(RoadmapBookmark.__table__)))
    postgres_db.migrate()
    with factory() as db:
        assert db.scalar(text("SELECT version_num FROM alembic_version")) == "0011"
        assert list(db.execute(select(RoadmapBookmark.__table__))) == before
        assert list(db.scalars(select(User.id).order_by(User.id))) == [7, 23]
        assert db.get(LocalProfile, 1).user_id == 7
        assert db.scalar(select(func.count()).select_from(RoadmapLessonNote)) == 0


@pytest.mark.parametrize("existing", [False, True])
def test_postgres_real_competing_note_writes_preserve_the_winner_and_exact_retry(
    migrated_db, existing
):
    factory = sessionmaker(migrated_db.engine, autoflush=False, expire_on_commit=False)
    with factory() as db:
        db.add(User(id=7, name="Owner", created_at=NOW))
        db.commit()
        db.add(LocalProfile(id=1, user_id=7))
        db.commit()
        loaded = profile_notes.get_note(db, SUBJECT, TOPIC)
        if existing:
            guard = {key: loaded["profile"][key] for key in ("id", "created_at")}
            loaded = profile_notes.save_note(
                db, SUBJECT, TOPIC, text="Baseline", revision=0, expected_profile=guard, now=NOW
            )
    expected = {key: loaded["profile"][key] for key in ("id", "created_at")}
    barrier = Barrier(2)

    def write(value):
        with factory() as db:
            barrier.wait(timeout=10)
            try:
                return profile_notes.save_note(
                    db,
                    SUBJECT,
                    TOPIC,
                    text=value,
                    revision=loaded["note"]["revision"],
                    expected_profile=expected,
                    now=NOW,
                )
            except HTTPException as problem:
                return problem.status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(write, ["first", "second"]))
    successes = [value for value in results if isinstance(value, dict)]
    assert len(successes) == 1 and results.count(409) == 1
    with factory() as db:
        replay = profile_notes.save_note(
            db,
            SUBJECT,
            TOPIC,
            text=successes[0]["note"]["text"],
            revision=0,
            expected_profile=expected,
            now=NOW,
        )
        assert replay["note"]["revision"] == loaded["note"]["revision"] + 1
        assert db.scalar(select(func.count()).select_from(RoadmapLessonNote)) == 1
