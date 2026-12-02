"""Canonical local identity, real separate-connection races and transaction safety."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from threading import Barrier, Lock

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi import HTTPException
from sqlalchemy import create_engine, func, select
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session, sessionmaker

from app.api.routes import get_local_user
from app.db import seed as seed_module
from app.db.base import (
    Attempt,
    Base,
    Game,
    LocalProfile,
    RoadmapBookmark,
    RoadmapTopicProgress,
    User,
)
from app.db.session import SessionLocal
from app.services import local_profile
from app.services.bookmarks import list_bookmarks, save_bookmark
from app.services.curriculum import lesson_for
from app.services.roadmaps import ROADMAP_TOPICS

NOW = datetime(2026, 11, 13, 7, 21, 0)


@pytest.fixture
def isolated(tmp_path):
    engine = create_engine(
        f"sqlite:///{(tmp_path / 'profile.sqlite3').as_posix()}",
        connect_args={"check_same_thread": False, "timeout": 10},
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, autoflush=False, expire_on_commit=False)
    try:
        yield engine, factory
    finally:
        engine.dispose()


def users_and_link(factory):
    with factory() as db:
        return (
            list(db.scalars(select(User.id).order_by(User.id))),
            list(db.execute(select(LocalProfile.id, LocalProfile.user_id))),
        )


def progress(owner):
    return RoadmapTopicProgress(
        user_id=owner,
        roadmap_slug="calculus",
        topic_slug="an-existing-topic",
        status="in_progress",
        quiz_score=0,
        time_spent_seconds=17,
        last_viewed_at=NOW,
    )


def apply_migration(connection, action):
    location = Path(__file__).parents[1] / "alembic/versions/0010_canonical_local_profile.py"
    spec = spec_from_file_location("local_profile_migration", location)
    assert spec and spec.loader
    migration = module_from_spec(spec)
    spec.loader.exec_module(migration)
    with Operations.context(MigrationContext.configure(connection)):
        getattr(migration, action)()


def test_first_resolution_commits_one_user_and_repeated_calls_use_the_fixed_mapping(isolated):
    _, factory = isolated
    with factory() as db:
        user = local_profile.resolve_local_user(db)
        assert isinstance(user, User)
        owner = user.id
        assert local_profile.resolve_local_user(db).id == owner
        assert get_local_user(db).id == owner
    assert users_and_link(factory) == ([owner], [(1, owner)])


def test_missing_mapping_adopts_lowest_legacy_user_without_deleting_or_merging(isolated):
    _, factory = isolated
    with factory() as db:
        db.add_all([User(id=9, name="Keep second user"), User(id=3, name="Original first user")])
        db.commit()
        db.add_all([progress(3), progress(9)])
        db.commit()
    with factory() as db:
        assert local_profile.resolve_local_user(db).id == 3
    assert users_and_link(factory) == ([3, 9], [(1, 3)])
    with factory() as db:
        assert list(db.scalars(select(User.name).order_by(User.id))) == [
            "Original first user",
            "Keep second user",
        ]
        assert list(
            db.scalars(select(RoadmapTopicProgress.user_id).order_by(RoadmapTopicProgress.user_id))
        ) == [3, 9]


def test_existing_mapping_never_retargets_to_a_lower_or_newer_user(isolated):
    _, factory = isolated
    with factory() as db:
        db.add_all([User(id=2, name="Other profile"), User(id=7, name="Canonical profile")])
        db.commit()
        db.add(LocalProfile(id=1, user_id=7))
        db.commit()
    with factory() as db:
        assert local_profile.resolve_local_user(db).id == 7
        db.add(User(id=1, name="Still not canonical"))
        db.commit()
    with factory() as db:
        assert local_profile.resolve_local_user(db).id == 7
    assert users_and_link(factory) == ([1, 2, 7], [(1, 7)])


@pytest.mark.parametrize("workers", [2, 8])
def test_real_file_sqlite_first_request_race_rolls_back_every_losing_new_user(isolated, workers):
    engine, factory = isolated
    barrier = Barrier(workers)
    lock = Lock()
    candidate_insertions = []

    class RacingSession(Session):
        def scalar(self, statement, *args, **kwargs):
            result = super().scalar(statement, *args, **kwargs)
            descriptions = getattr(statement, "column_descriptions", ())
            if (
                descriptions
                and descriptions[0].get("entity") is User
                and not self.info.get("waited")
            ):
                self.info["waited"] = True
                assert result is None
                barrier.wait(timeout=20)
            return result

        def flush(self, *args, **kwargs):
            candidates = [item for item in self.new if isinstance(item, User)]
            result = super().flush(*args, **kwargs)
            if candidates:
                with lock:
                    candidate_insertions.extend(item.id for item in candidates)
            return result

    concurrent = sessionmaker(engine, class_=RacingSession, autoflush=False, expire_on_commit=False)

    def request(_):
        with concurrent() as db:
            return local_profile.resolve_local_user(db).id

    with ThreadPoolExecutor(max_workers=workers) as executor:
        owners = list(executor.map(request, range(workers)))
    assert len(set(owners)) == 1
    assert len(candidate_insertions) == workers  # Losing inserts really happened, then rolled back.
    assert users_and_link(factory) == ([owners[0]], [(1, owners[0])])


def test_real_legacy_adoption_race_creates_one_mapping_and_no_extra_users(isolated, monkeypatch):
    _, factory = isolated
    with factory() as db:
        db.add_all([User(id=4, name="First"), User(id=11, name="Second")])
        db.commit()
    original = local_profile._mapped_user
    barrier = Barrier(2)

    def pause(db):
        user = original(db)
        if user is None and not db.info.get("waited"):
            db.info["waited"] = True
            barrier.wait(timeout=20)
        return user

    monkeypatch.setattr(local_profile, "_mapped_user", pause)

    def request(_):
        with factory() as db:
            return local_profile.resolve_local_user(db).id

    with ThreadPoolExecutor(max_workers=2) as executor:
        assert list(executor.map(request, range(2))) == [4, 4]
    assert users_and_link(factory) == ([4, 11], [(1, 4)])


@pytest.mark.parametrize("legacy", [False, True])
def test_migration_backfill_and_downgrade_preserve_every_legacy_record(tmp_path, legacy):
    engine = create_engine(f"sqlite:///{(tmp_path / 'migration.sqlite3').as_posix()}")
    try:
        with engine.begin() as connection:
            Base.metadata.create_all(connection, tables=[User.__table__, RoadmapBookmark.__table__])
            if legacy:
                connection.execute(
                    User.__table__.insert(),
                    [
                        {"id": 9, "name": "Second", "created_at": NOW},
                        {"id": 3, "name": "First", "created_at": NOW},
                    ],
                )
                connection.execute(
                    RoadmapBookmark.__table__.insert(),
                    {
                        "user_id": 9,
                        "roadmap_slug": "calculus",
                        "topic_slug": "old-topic",
                        "bookmarked": False,
                        "revision": 8,
                        "updated_at": NOW,
                    },
                )
            apply_migration(connection, "upgrade")
            assert list(connection.execute(select(LocalProfile.id, LocalProfile.user_id))) == (
                [(1, 3)] if legacy else []
            )
            assert list(connection.execute(select(User.id).order_by(User.id)).scalars()) == (
                [3, 9] if legacy else []
            )
            before = list(connection.execute(select(RoadmapBookmark.__table__)))
            apply_migration(connection, "downgrade")
            assert list(connection.execute(select(RoadmapBookmark.__table__))) == before
            assert list(connection.execute(select(User.id).order_by(User.id)).scalars()) == (
                [3, 9] if legacy else []
            )
    finally:
        engine.dispose()


def test_database_rejects_a_second_singleton_id_and_service_fails_closed_on_dangling_link(isolated):
    _, factory = isolated
    with factory() as db:
        db.add(User(id=1, name="Do not fall back to me"))
        db.commit()
        db.add(LocalProfile(id=2, user_id=1))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
        # SQLite FK enforcement is deliberately not enabled here: simulate an
        # externally corrupted link and ensure the application also guards it.
        db.add(LocalProfile(id=1, user_id=999))
        db.commit()
    with factory() as db:
        with pytest.raises(HTTPException) as error:
            local_profile.resolve_local_user(db)
        assert error.value.status_code == 503 and "missing" in error.value.detail
    assert users_and_link(factory) == ([1], [(1, 999)])


@pytest.mark.parametrize("phase", ["read", "commit-before", "commit-after"])
def test_transient_busy_or_ambiguous_commit_retries_without_duplicate_users(
    isolated, monkeypatch, phase
):
    _, factory = isolated
    original_read = local_profile._mapped_user
    original_commit = Session.commit
    fired = False

    def busy_read(db):
        nonlocal fired
        if phase == "read" and not fired:
            fired = True
            raise OperationalError("SELECT", {}, RuntimeError("database is locked"))
        return original_read(db)

    def busy_commit(db):
        nonlocal fired
        if (
            phase.startswith("commit")
            and not fired
            and any(isinstance(row, LocalProfile) for row in db.new)
        ):
            fired = True
            if phase == "commit-after":
                original_commit(db)
            raise OperationalError(
                "COMMIT", {}, RuntimeError("serialization or connection failure")
            )
        return original_commit(db)

    monkeypatch.setattr(local_profile, "_mapped_user", busy_read)
    monkeypatch.setattr(Session, "commit", busy_commit)
    with factory() as db:
        owner = local_profile.resolve_local_user(db).id
    assert fired and users_and_link(factory) == ([owner], [(1, owner)])


def test_exhausted_database_conflicts_are_bounded_retryable_and_never_return_speculative_user(
    isolated, monkeypatch
):
    _, factory = isolated
    calls = 0

    def always_busy(db):
        nonlocal calls
        calls += 1
        raise OperationalError("SELECT", {}, RuntimeError("database is locked"))

    monkeypatch.setattr(local_profile, "_mapped_user", always_busy)
    with factory() as db:
        with pytest.raises(HTTPException) as error:
            local_profile.resolve_local_user(db)
        assert error.value.status_code == 503
        assert error.value.headers["Retry-After"] == "1"
    assert calls == local_profile.MAX_BOOTSTRAP_ATTEMPTS
    assert users_and_link(factory) == ([], [])


@pytest.mark.parametrize("mapped", [False, True])
def test_pending_unrelated_writes_are_rejected_without_flush_commit_or_rollback(isolated, mapped):
    _, factory = isolated
    with factory() as db:
        db.add(User(id=1, name="Existing"))
        db.commit()
        if mapped:
            db.add(LocalProfile(id=1, user_id=1))
            db.commit()
    with factory() as db:
        row = progress(1)
        db.add(row)
        with pytest.raises(HTTPException) as error:
            local_profile.resolve_local_user(db)
        assert error.value.status_code == 409
        assert row in db.new and row.id is None
        with factory() as reader:
            assert reader.scalar(select(func.count()).select_from(RoadmapTopicProgress)) == 0
        db.commit()  # The caller, not the resolver, still owns these changes.
    with factory() as reader:
        assert reader.scalar(select(func.count()).select_from(RoadmapTopicProgress)) == 1
    assert users_and_link(factory) == ([1], [(1, 1)] if mapped else [])


@pytest.mark.parametrize("mapped", [False, True])
def test_already_flushed_work_is_never_committed_or_rolled_back_by_resolution(isolated, mapped):
    _, factory = isolated
    with factory() as db:
        db.add(User(id=1, name="Existing"))
        db.commit()
        if mapped:
            db.add(LocalProfile(id=1, user_id=1))
            db.commit()
    with factory() as db:
        row = progress(1)
        db.add(row)
        db.flush()
        assert not db.new and not db.dirty
        if mapped:
            assert local_profile.resolve_local_user(db).id == 1
        else:
            with pytest.raises(HTTPException) as error:
                local_profile.resolve_local_user(db)
            assert error.value.status_code == 409
        assert db.get(RoadmapTopicProgress, row.id) is row
        with factory() as reader:
            assert reader.scalar(select(func.count()).select_from(RoadmapTopicProgress)) == 0
        db.commit()
    with factory() as reader:
        assert reader.scalar(select(func.count()).select_from(RoadmapTopicProgress)) == 1


def test_existing_profile_read_failure_does_not_rollback_caller_transaction(isolated, monkeypatch):
    _, factory = isolated
    with factory() as db:
        local_profile.resolve_local_user(db)
    with factory() as db:
        row = progress(1)
        db.add(row)
        db.flush()

        def busy(db):
            raise OperationalError("SELECT", {}, RuntimeError("database is locked"))

        monkeypatch.setattr(local_profile, "_mapped_user", busy)
        with pytest.raises(HTTPException) as error:
            local_profile.resolve_local_user(db)
        assert error.value.status_code == 503
        assert db.in_transaction() and db.get(RoadmapTopicProgress, row.id) is row
        db.commit()
    with factory() as reader:
        assert reader.scalar(select(func.count()).select_from(RoadmapTopicProgress)) == 1


def test_pending_user_edits_and_deletions_are_not_refreshed_or_discarded(isolated):
    _, factory = isolated
    with factory() as db:
        local_profile.resolve_local_user(db)
    with factory() as db:
        user = db.get(User, 1)
        original = user.name
        user.name = "Unsaved edit"
        with pytest.raises(HTTPException):
            local_profile.resolve_local_user(db)
        assert user.name == "Unsaved edit" and user in db.dirty
        db.rollback()
        assert user.name == original
        db.delete(user)
        with pytest.raises(HTTPException):
            local_profile.resolve_local_user(db)
        assert user in db.deleted
        db.rollback()


def test_seed_and_api_wrapper_share_canonical_identity_and_demo_seed_is_idempotent(
    isolated, monkeypatch
):
    engine, factory = isolated
    monkeypatch.setattr(seed_module, "engine", engine)
    monkeypatch.setattr(seed_module, "SessionLocal", factory)
    with factory() as db:
        db.add_all([User(id=3, name="Canonical legacy"), User(id=9, name="Other legacy")])
        db.commit()
    seed_module.seed(include_demo=True)
    seed_module.seed(include_demo=True)
    with factory() as db:
        assert get_local_user(db).id == 3
        assert list(db.scalars(select(Attempt.user_id))) == [3] * 11
        assert db.scalar(select(func.count()).select_from(Game)) == 11
    assert users_and_link(factory) == ([3, 9], [(1, 3)])


def test_canonical_resolution_preserves_explicit_secondary_owner_service_isolation(isolated):
    _, factory = isolated
    with factory() as db:
        owner = local_profile.resolve_local_user(db).id
        db.add(User(id=9, name="Secondary"))
        db.commit()
        for user_id, bookmarked in [(owner, True), (9, False)]:
            save_bookmark(
                db,
                user_id,
                "calculus",
                "function-composition-and-inverses",
                bookmarked=bookmarked,
                revision=0,
                now=NOW,
            )
        assert list_bookmarks(db, owner)["items"][0]["bookmarked"] is True
        assert list_bookmarks(db, 9)["items"][0]["bookmarked"] is False
        assert get_local_user(db).id == owner


def pause_first_empty_mapping(monkeypatch, workers):
    original = local_profile._mapped_user
    barrier = Barrier(workers)

    def pause(db):
        user = original(db)
        if user is None and not db.info.get("profile_waited"):
            db.info["profile_waited"] = True
            barrier.wait(timeout=20)
        return user

    monkeypatch.setattr(local_profile, "_mapped_user", pause)


def test_parallel_fresh_profile_read_endpoints_share_one_owner(client, monkeypatch):
    paths = [
        "/api/roadmaps/progress",
        "/api/roadmaps/bookmarks",
        "/api/roadmaps/assessment-sessions",
        "/api/roadmaps/study-preferences",
        "/api/roadmaps/review-plan",
        "/api/roadmaps/calculus/exam-readiness",
    ]
    pause_first_empty_mapping(monkeypatch, len(paths))
    with ThreadPoolExecutor(max_workers=len(paths)) as executor:
        responses = list(executor.map(client.get, paths))
    assert all(response.status_code == 200 for response in responses), [
        (response.status_code, response.text) for response in responses
    ]
    assert users_and_link(SessionLocal) == ([1], [(1, 1)])


def test_parallel_initial_bookmark_and_progress_writes_attach_to_same_durable_owner(
    client, monkeypatch
):
    pause_first_empty_mapping(monkeypatch, 2)
    topic = next(
        item for item in ROADMAP_TOPICS["calculus"] if lesson_for("calculus", item) is None
    )

    def write(kind):
        if kind == "bookmark":
            return client.put(
                "/api/roadmaps/bookmarks/calculus/function-composition-and-inverses",
                json={"bookmarked": True, "revision": 0},
            )
        return client.patch(
            f"/api/roadmaps/calculus/topics/{topic}", json={"status": "in_progress"}
        )

    with ThreadPoolExecutor(max_workers=2) as executor:
        responses = list(executor.map(write, ["bookmark", "progress"]))
    assert all(response.status_code == 200 for response in responses), [
        (response.status_code, response.text) for response in responses
    ]
    with SessionLocal() as db:
        assert list(db.scalars(select(RoadmapBookmark.user_id))) == [1]
        assert list(db.scalars(select(RoadmapTopicProgress.user_id))) == [1]
    assert users_and_link(SessionLocal) == ([1], [(1, 1)])
