"""Real PostgreSQL migrations, ownership races and coherent read-only exports."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from threading import Barrier, Event, Lock, Thread

import pytest
from fastapi import HTTPException
from sqlalchemy import delete, event, func, select, text, update
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.db.base import (
    LocalProfile,
    RoadmapBookmark,
    RoadmapTopicProgress,
    StudyPreferences,
    User,
)
from app.services import bookmarks, data_export, local_profile
from app.services.local_profile import resolve_local_user

NOW = datetime(2026, 11, 13, 8)
SUBJECT = "probability"
TOPIC = "sum-and-product-rules"


def factory_for(database, session_type=Session):
    return sessionmaker(
        database.engine, class_=session_type, autoflush=False, expire_on_commit=False
    )


def owner_for(factory):
    with factory() as db:
        return resolve_local_user(db).id


def save(db, owner, desired, revision):
    return bookmarks.save_bookmark(
        db, owner, SUBJECT, TOPIC, bookmarked=desired, revision=revision, now=NOW
    )


def test_fresh_all_migrations_create_empty_profile_then_initialize_atomically(postgres_db):
    postgres_db.migrate()
    factory = factory_for(postgres_db)
    with factory() as db:
        assert db.scalar(text("SELECT version_num FROM alembic_version")) == "0010"
        assert db.scalar(select(func.count()).select_from(User)) == 0
        assert db.scalar(select(func.count()).select_from(LocalProfile)) == 0
    owner = owner_for(factory)
    with factory() as db:
        assert list(db.scalars(select(User.id))) == [owner]
        assert list(db.execute(select(LocalProfile.id, LocalProfile.user_id))) == [(1, owner)]
    # Re-running head is a no-op and keeps the same canonical identity.
    postgres_db.migrate()
    assert owner_for(factory) == owner


def test_real_0009_to_0010_legacy_backfill_preserves_secondary_owned_data(postgres_db):
    postgres_db.migrate("0009")
    factory = factory_for(postgres_db)
    with factory() as db:
        db.add_all(
            [
                User(id=23, name="Secondary legacy", created_at=NOW),
                User(id=7, name="First legacy", created_at=NOW),
            ]
        )
        db.commit()
        db.add_all(
            [
                RoadmapBookmark(
                    user_id=23,
                    roadmap_slug=SUBJECT,
                    topic_slug=TOPIC,
                    bookmarked=False,
                    revision=6,
                    updated_at=NOW,
                ),
                RoadmapTopicProgress(
                    user_id=7,
                    roadmap_slug=SUBJECT,
                    topic_slug=TOPIC,
                    status="completed",
                    quiz_score=88,
                    quiz_attempts=2,
                    independent_score=75,
                    mastery_version=1,
                    time_spent_seconds=91,
                    last_viewed_at=NOW,
                    completed_at=NOW,
                ),
            ]
        )
        db.commit()
    postgres_db.migrate()
    assert owner_for(factory) == 7
    with factory() as db:
        assert list(db.scalars(select(User.id).order_by(User.id))) == [7, 23]
        assert db.get(LocalProfile, 1).user_id == 7
        bookmark = db.scalars(select(RoadmapBookmark)).one()
        assert (bookmark.user_id, bookmark.bookmarked, bookmark.revision) == (23, False, 6)
        progress = db.scalars(select(RoadmapTopicProgress)).one()
        assert (
            progress.user_id,
            progress.quiz_score,
            progress.independent_score,
            progress.time_spent_seconds,
        ) == (7, 88, 75, 91)
        # A lower id introduced later must not retarget the established mapping.
        db.add(User(id=1, name="Later lower id"))
        db.commit()
    assert owner_for(factory) == 7


@pytest.mark.parametrize("workers", [2, 8])
def test_simultaneous_bootstrap_rolls_back_losing_users_without_assuming_id_one(
    migrated_db, workers
):
    barrier = Barrier(workers)
    lock = Lock()
    inserted_candidates = []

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
            candidates = [row for row in self.new if isinstance(row, User)]
            result = super().flush(*args, **kwargs)
            if candidates:
                with lock:
                    inserted_candidates.extend(row.id for row in candidates)
            return result

    factory = factory_for(migrated_db, RacingSession)

    def bootstrap(_):
        with factory() as db:
            return resolve_local_user(db).id

    with ThreadPoolExecutor(max_workers=workers) as executor:
        owners = list(executor.map(bootstrap, range(workers)))
    assert len(set(owners)) == 1
    assert len(inserted_candidates) == workers
    assert len(set(inserted_candidates)) == workers  # Real PG sequences are not rolled back.
    with Session(migrated_db.engine) as db:
        assert list(db.scalars(select(User.id))) == [owners[0]]
        assert list(db.execute(select(LocalProfile.id, LocalProfile.user_id))) == [(1, owners[0])]
        assert (
            not set(inserted_candidates)
            .difference(owners)
            .intersection(db.scalars(select(User.id)))
        )


def test_simultaneous_legacy_adoption_preserves_both_profiles_and_their_records(
    migrated_db, monkeypatch
):
    factory = factory_for(migrated_db)
    with factory() as db:
        db.add_all([User(id=7, name="First legacy"), User(id=23, name="Other legacy")])
        db.commit()
        save(db, 7, True, 0)
        save(db, 23, False, 0)
    original = local_profile._mapped_user
    barrier = Barrier(2)

    def synchronize_absent_mapping(db):
        user = original(db)
        if user is None and not db.info.get("waited"):
            db.info["waited"] = True
            barrier.wait(timeout=20)
        return user

    monkeypatch.setattr(local_profile, "_mapped_user", synchronize_absent_mapping)

    def adopt(_):
        with factory() as db:
            return resolve_local_user(db).id

    with ThreadPoolExecutor(max_workers=2) as executor:
        assert list(executor.map(adopt, range(2))) == [7, 7]
    with factory() as db:
        assert list(db.scalars(select(User.id).order_by(User.id))) == [7, 23]
        assert list(db.execute(select(LocalProfile.id, LocalProfile.user_id))) == [(1, 7)]
        first, second = bookmarks.list_bookmarks(db, 7), bookmarks.list_bookmarks(db, 23)
        assert first["items"][0]["bookmarked"] is True
        assert second["items"][0]["bookmarked"] is False
        assert first["items"][0]["revision"] == second["items"][0]["revision"] == 1


def test_real_database_rejects_extra_mapping_and_deletion_of_canonical_owner(migrated_db):
    factory = factory_for(migrated_db)
    owner = owner_for(factory)
    with factory() as db:
        other = User(name="Other profile")
        db.add(other)
        db.commit()
        db.add(LocalProfile(id=2, user_id=other.id))
        with pytest.raises(IntegrityError) as singleton_error:
            db.commit()
        assert singleton_error.value.orig.sqlstate == "23514"  # check_violation
        db.rollback()
        with pytest.raises(IntegrityError) as owner_error:
            db.execute(delete(User).where(User.id == owner))
        assert owner_error.value.orig.sqlstate == "23503"  # foreign_key_violation
        db.rollback()
        assert db.get(LocalProfile, 1).user_id == owner
        assert db.scalar(select(func.count()).select_from(LocalProfile)) == 1
        assert db.scalar(select(func.count()).select_from(User)) == 2


@pytest.mark.parametrize("desired", [(True, True), (True, False), (False, False)])
def test_owned_bookmark_insert_race_recovers_identical_state_or_conflicts(
    migrated_db, monkeypatch, desired
):
    factory = factory_for(migrated_db)
    owner = owner_for(factory)
    with factory() as db:
        other = User(name="Secondary profile")
        db.add(other)
        db.commit()
        secondary = other.id
        save(db, secondary, False, 0)
    barrier = Barrier(2)
    original_read = bookmarks._owned_row

    def synchronized_read(db, user_id, roadmap_slug, topic_slug, *, lock=False):
        row = original_read(db, user_id, roadmap_slug, topic_slug, lock=lock)
        if user_id == owner and lock and row is None and not db.info.get("waited"):
            db.info["waited"] = True
            barrier.wait(timeout=20)
        return row

    monkeypatch.setattr(bookmarks, "_owned_row", synchronized_read)

    def write(state):
        with factory() as db:
            try:
                return 200, save(db, owner, state, 0)
            except HTTPException as error:
                return error.status_code, None

    with ThreadPoolExecutor(max_workers=2) as executor:
        outcomes = list(executor.map(write, desired))
    assert sorted(status for status, _ in outcomes) == (
        [200, 200] if desired[0] == desired[1] else [200, 409]
    )
    with factory() as db:
        mine = bookmarks.list_bookmarks(db, owner)["items"]
        theirs = bookmarks.list_bookmarks(db, secondary)["items"]
        assert len(mine) == 1 and mine[0]["revision"] == 1
        assert theirs[0]["bookmarked"] is False and theirs[0]["revision"] == 1
        assert all(row is None or row == mine[0] for _, row in outcomes)
        if mine[0]["bookmarked"] is False:
            with pytest.raises(HTTPException) as error:
                save(db, owner, True, 0)
            assert error.value.status_code == 409  # A stale insert cannot resurrect removal.


def test_owned_existing_bookmark_updates_serialize_and_stale_add_cannot_undo_removal(migrated_db):
    factory = factory_for(migrated_db)
    owner = owner_for(factory)
    with factory() as db:
        save(db, owner, False, 0)
    barrier = Barrier(2)

    def add(_):
        with factory() as db:
            barrier.wait(timeout=20)
            return save(db, owner, True, 1)

    with ThreadPoolExecutor(max_workers=2) as executor:
        added = list(executor.map(add, range(2)))
    assert added[0] == added[1] and added[0]["revision"] == 2
    barrier = Barrier(2)

    def overlap(desired):
        with factory() as db:
            barrier.wait(timeout=20)
            try:
                return 200, save(db, owner, desired, 2 if not desired else 1)
            except HTTPException as error:
                return error.status_code, None

    with ThreadPoolExecutor(max_workers=2) as executor:
        outcomes = list(executor.map(overlap, [False, True]))
    assert outcomes[0][0] == 200 and outcomes[1][0] in {200, 409}
    with factory() as db:
        saved = bookmarks.list_bookmarks(db, owner)["items"][0]
        assert saved["bookmarked"] is False and saved["revision"] == 3


def seed_export_data(factory):
    owner = owner_for(factory)
    with factory() as db:
        db.add(
            StudyPreferences(
                user_id=owner, goal_minutes=20, session_minutes=10, revision=1, updated_at=NOW
            )
        )
        db.commit()
        save(db, owner, False, 0)
        other = User(name="OTHER_OWNER_PRIVATE")
        db.add(other)
        db.commit()
        save(db, other.id, True, 0)
    return owner


def test_export_remains_coherent_while_another_transaction_commits_between_sections(migrated_db):
    factory = factory_for(migrated_db)
    owner = seed_export_data(factory)
    snapshot_ready, writer_done = Event(), Event()
    observed, writer_errors = [], []
    paused = False

    def commit_later():
        try:
            assert snapshot_ready.wait(timeout=20)
            with migrated_db.engine.begin() as connection:
                connection.execute(
                    update(StudyPreferences)
                    .where(StudyPreferences.user_id == owner)
                    .values(goal_minutes=40, revision=2)
                )
                connection.execute(
                    update(RoadmapBookmark)
                    .where(RoadmapBookmark.user_id == owner)
                    .values(bookmarked=True, revision=2)
                )
        except BaseException as error:
            writer_errors.append(error)
        finally:
            writer_done.set()

    def pause_after_preferences(connection, cursor, statement, parameters, context, executemany):
        nonlocal paused
        if (
            not paused
            and statement.lstrip().upper().startswith("SELECT")
            and "study_preferences" in statement
        ):
            paused = True
            observed.append(
                (
                    connection.exec_driver_sql("SHOW transaction_isolation").scalar_one(),
                    connection.exec_driver_sql("SHOW transaction_read_only").scalar_one(),
                )
            )
            snapshot_ready.set()
            assert writer_done.wait(timeout=20)

    writer = Thread(target=commit_later, daemon=True)
    event.listen(migrated_db.engine, "after_cursor_execute", pause_after_preferences)
    writer.start()
    try:
        with factory() as db:
            archive = data_export.learning_export(db, owner, now=NOW)
    finally:
        snapshot_ready.set()
        writer.join(timeout=20)
        event.remove(migrated_db.engine, "after_cursor_execute", pause_after_preferences)
    assert not writer.is_alive() and not writer_errors
    assert observed == [("repeatable read", "on")]
    assert archive["data"]["preferences"]["goal_minutes"] == 20
    assert archive["data"]["bookmarks"][0]["bookmarked"] is False
    assert archive["data"]["bookmarks"][0]["revision"] == 1
    assert archive["counts"]["saved_bookmarks"] == 0
    assert "OTHER_OWNER_PRIVATE" not in str(archive)
    with factory() as db:
        assert db.get(StudyPreferences, owner).goal_minutes == 40
        assert bookmarks.list_bookmarks(db, owner)["items"][0]["bookmarked"] is True
        assert bookmarks.list_bookmarks(db, owner)["items"][0]["revision"] == 2


def test_export_snapshot_rejects_actual_writes_on_real_postgres(migrated_db, monkeypatch):
    factory = factory_for(migrated_db)
    owner = seed_export_data(factory)
    original = data_export._build_export
    checked = False

    def check_read_only(db, user_id, now):
        nonlocal checked
        assert db.scalar(text("SHOW transaction_isolation")) == "repeatable read"
        assert db.scalar(text("SHOW transaction_read_only")) == "on"
        with pytest.raises(DBAPIError) as error, db.begin_nested():
            db.execute(update(User).where(User.id == owner).values(name="MUST_NOT_WRITE"))
        assert error.value.orig.sqlstate == "25006"  # read_only_sql_transaction
        checked = True
        return original(db, user_id, now)

    monkeypatch.setattr(data_export, "_build_export", check_read_only)
    with factory() as db:
        archive = data_export.learning_export(db, owner, now=NOW)
    assert checked and archive["profile"]["id"] == owner
    with factory() as db:
        assert db.get(User, owner).name != "MUST_NOT_WRITE"
