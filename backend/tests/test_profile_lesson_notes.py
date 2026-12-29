"""Canonical owned profile notes, exact CAS retries, data preservation and races."""

import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from threading import Barrier

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, func, select, update
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session, sessionmaker

from app.api import profile_notes as note_api
from app.db.base import (
    Base,
    LocalProfile,
    RoadmapAssessmentSession,
    RoadmapLessonNote,
    RoadmapQuestionAttempt,
    RoadmapTopicProgress,
    User,
)
from app.db.session import SessionLocal
from app.services import curriculum as curriculum_service
from app.services import profile_notes
from app.services.roadmaps import ROADMAP_TOPICS

NOW = datetime(2026, 11, 14, 9, 0, 0, 123456)
SLUG = "real-analysis"
TOPIC = "construction-of-the-reals-overview"
URL = f"/api/roadmaps/profile-notes/{SLUG}/{TOPIC}"
LIST = "/api/roadmaps/profile-notes"


def identity(value):
    return {key: value["profile"][key] for key in ("id", "created_at")}


def get(client, monkeypatch):
    monkeypatch.setattr(note_api, "utc_now", lambda: NOW)
    response = client.get(URL)
    assert response.status_code == 200
    return response.json()


def put(client, reviewed, text, revision=None, **extra):
    return client.put(
        URL,
        json={
            "text": text,
            "revision": reviewed["note"]["revision"] if revision is None else revision,
            "expected_profile": identity(reviewed),
            **extra,
        },
    )


def test_read_only_empty_get_and_list_do_not_invent_note_or_learning_rows(client, monkeypatch):
    data = get(client, monkeypatch)
    assert data["note"] == {
        "lesson_id": f"{SLUG}:{TOPIC}",
        "roadmap_slug": SLUG,
        "topic_slug": TOPIC,
        "text": "",
        "revision": 0,
        "exists": False,
        "created_at": None,
        "updated_at": None,
    }
    assert client.get(LIST).json()["items"] == []
    assert (
        data["profile"]["created_at"].endswith("Z")
        and len(data["profile"]["created_at"].split(".")[1]) == 7
    )
    for url in (URL, LIST):
        assert client.get(url).headers["cache-control"] == "private, no-store"
    with SessionLocal() as db:
        for model in (
            RoadmapLessonNote,
            RoadmapTopicProgress,
            RoadmapQuestionAttempt,
            RoadmapAssessmentSession,
        ):
            assert db.scalar(select(func.count()).select_from(model)) == 0


def test_exact_unicode_save_empty_tombstone_stale_conflicts_and_same_state_retry(
    client, monkeypatch
):
    initial = get(client, monkeypatch)
    text = "  α and β\nLiteral $x$ and <script>text</script>.  "
    saved = put(client, initial, text)
    assert saved.status_code == 200 and saved.headers["cache-control"] == "private, no-store"
    one = saved.json()
    assert one["note"]["text"] == text and one["note"]["revision"] == 1
    assert one["note"]["created_at"] == one["note"]["updated_at"] == "2026-11-14T09:00:00.123456Z"
    monkeypatch.setattr(note_api, "utc_now", lambda: NOW + timedelta(hours=1))
    assert put(client, initial, text).json() == one
    cleared = put(client, one, "").json()
    assert (
        cleared["note"]["exists"] is True
        and cleared["note"]["revision"] == 2
        and cleared["note"]["text"] == ""
    )
    assert put(client, initial, "").json() == cleared
    assert put(client, initial, text).status_code == 409
    assert put(client, cleared, "", revision=999).status_code == 409
    assert client.get(URL).json() == cleared


@pytest.mark.parametrize(
    "change",
    [
        {"text": None},
        {"text": []},
        {"text": 123},
        {"text": "x" * 4001},
        {"text": "\ud800"},
        {"text": "Keep raw \x00 browser text"},
        {"revision": True},
        {"revision": 1.0},
        {"revision": -1},
        {"revision": 2147483648},
        {"user_id": 2},
        {"quiz_score": 100},
        {"expected_profile": {"id": True, "created_at": "2026-01-01T00:00:00.000000Z"}},
    ],
)
def test_strict_input_rejection_is_private_and_never_echoes_raw_note_text(
    client, monkeypatch, change
):
    initial = get(client, monkeypatch)
    body = {
        "text": "do-not-echo-raw-note",
        "revision": 0,
        "expected_profile": identity(initial),
        **change,
    }
    result = client.put(
        URL,
        content=json.dumps(body, ensure_ascii=True),
        headers={"Content-Type": "application/json"},
    )
    assert result.status_code == 422 and result.headers["cache-control"] == "private, no-store"
    assert "do-not-echo-raw-note" not in result.text
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(RoadmapLessonNote)) == 0


@pytest.mark.parametrize("nested", [False, True])
def test_validation_locations_never_echo_private_extra_field_names(client, monkeypatch, nested):
    initial = get(client, monkeypatch)
    sentinel = "PRIVATE-NOTE-KEY-DO-NOT-ECHO\n<personal text>"
    raw_text = "PRIVATE-NOTE-VALUE-DO-NOT-ECHO"
    body = {"text": raw_text, "revision": 0, "expected_profile": identity(initial)}
    if nested:
        body["expected_profile"][sentinel] = "private extra value"
    else:
        body[sentinel] = "private extra value"
    result = client.put(URL, json=body)
    assert result.status_code == 422 and result.headers["cache-control"] == "private, no-store"
    assert sentinel not in result.text and "PRIVATE-NOTE-KEY" not in result.text
    assert raw_text not in result.text and "private extra value" not in result.text
    assert result.json()["detail"][0]["loc"] == (
        ["body", "expected_profile", "field"] if nested else ["body", "field"]
    )
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(RoadmapLessonNote)) == 0


def test_all_300_canonical_topics_include_outline_workspaces_without_requiring_teaching(
    client, monkeypatch
):
    initial = get(client, monkeypatch)
    assert sum(map(len, ROADMAP_TOPICS.values())) == 300
    with SessionLocal() as db:
        for slug, topics in ROADMAP_TOPICS.items():
            for topic in topics:
                assert profile_notes.get_note(db, slug, topic)["note"]["revision"] == 0
    assert (
        client.get("/api/roadmaps/profile-notes/probability/not-a-canonical-topic").status_code
        == 404
    )
    assert client.get(f"/api/roadmaps/profile-notes/probability/{TOPIC}").status_code == 404
    outline = next(
        topic
        for topic in ROADMAP_TOPICS[SLUG]
        if curriculum_service.lesson_for(SLUG, topic) is None
    )
    endpoint = f"/api/roadmaps/profile-notes/{SLUG}/{outline}"
    note = client.get(endpoint).json()
    response = client.put(
        endpoint,
        json={"text": "Outline workspace notes", "revision": 0, "expected_profile": identity(note)},
    )
    assert response.status_code == 200

    def unavailable():
        raise HTTPException(503, "Teaching withdrawn")

    monkeypatch.setattr(curriculum_service, "curriculum", unavailable)
    assert client.get(endpoint).json()["note"]["text"] == "Outline workspace notes"
    assert put(client, initial, "Canonical note despite publication outage").status_code == 200


def test_current_canonical_owner_is_never_selected_from_payload_or_query_and_export_is_owned(
    client,
):
    with SessionLocal() as db:
        db.add_all(
            [User(id=7, name="Current", created_at=NOW), User(id=2, name="Other", created_at=NOW)]
        )
        db.commit()
        db.add(LocalProfile(id=1, user_id=7))
        db.add_all(
            [
                RoadmapLessonNote(
                    user_id=7,
                    roadmap_slug=SLUG,
                    topic_slug=TOPIC,
                    text="Owned note",
                    revision=3,
                    created_at=NOW,
                    updated_at=NOW,
                ),
                RoadmapLessonNote(
                    user_id=2,
                    roadmap_slug=SLUG,
                    topic_slug=TOPIC,
                    text="FOREIGN_PRIVATE_NOTE",
                    revision=9,
                    created_at=NOW,
                    updated_at=NOW,
                ),
            ]
        )
        db.commit()
    own = client.get(URL + "?user_id=2").json()
    assert own["profile"]["id"] == 7 and own["note"]["text"] == "Owned note"
    request = {
        "text": "Do not write into another profile",
        "revision": 9,
        "expected_profile": {"id": 2, "created_at": own["profile"]["created_at"]},
    }
    assert client.put(URL, json=request).status_code == 409
    assert [note["text"] for note in client.get(LIST).json()["items"]] == ["Owned note"]
    exported = client.get("/api/roadmaps/data/export")
    assert exported.status_code == 200 and exported.headers["cache-control"] == "private, no-store"
    assert exported.json()["counts"]["profile_lesson_notes"] == 1
    assert exported.json()["data"]["profile_lesson_notes"][0]["text"] == "Owned note"
    assert "FOREIGN_PRIVATE_NOTE" not in exported.text


def test_profile_switch_and_reused_id_timestamp_require_explicit_new_review(client, monkeypatch):
    old = get(client, monkeypatch)
    assert put(client, old, "Original owner copy").status_code == 200
    with SessionLocal() as db:
        db.add(User(id=44, name="New profile", created_at=NOW))
        db.commit()
        db.execute(update(LocalProfile).where(LocalProfile.id == 1).values(user_id=44))
        db.commit()
    assert put(client, old, "Old editor must not be saved automatically").status_code == 409
    new = client.get(URL).json()
    assert new["profile"]["id"] == 44 and new["note"]["revision"] == 0
    with SessionLocal() as db:
        user = db.get(User, 44)
        user.created_at = NOW + timedelta(days=1)
        db.commit()
    assert put(client, new, "Same numeric ID, changed durable identity").status_code == 409
    fresh = client.get(URL).json()
    with SessionLocal() as db:
        user = db.get(User, 44)
        user.name = "Renamed only"
        db.commit()
    saved = put(client, fresh, "Explicitly saved into reviewed profile")
    assert saved.status_code == 200 and saved.json()["profile"]["name"] == "Renamed only"
    with SessionLocal() as db:
        assert (
            db.scalars(
                select(RoadmapLessonNote).where(RoadmapLessonNote.user_id == old["profile"]["id"])
            )
            .one()
            .text
            == "Original owner copy"
        )


def test_response_loss_retry_is_idempotent_but_never_overwrites_newer_differing_text(
    client, monkeypatch
):
    initial = get(client, monkeypatch)
    original = Session.commit
    fired = False

    def ambiguous(db):
        nonlocal fired
        is_note = any(isinstance(row, RoadmapLessonNote) for row in db.new)
        original(db)
        if is_note and not fired:
            fired = True
            raise OperationalError("COMMIT", {}, RuntimeError("response lost after commit"))

    monkeypatch.setattr(Session, "commit", ambiguous)
    assert put(client, initial, "First exact text").status_code == 409
    recovered = put(client, initial, "First exact text")
    assert recovered.status_code == 200 and recovered.json()["note"]["revision"] == 1
    newer = put(client, recovered.json(), "A newer different version").json()
    assert newer["note"]["revision"] == 2
    assert put(client, initial, "First exact text").status_code == 409
    assert client.get(URL).json()["note"]["text"] == "A newer different version"


def test_notes_never_change_existing_learning_rows_or_frozen_assignments(client, monkeypatch):
    initial = get(client, monkeypatch)
    owner = initial["profile"]["id"]
    with SessionLocal() as db:
        db.add(
            RoadmapTopicProgress(
                user_id=owner,
                roadmap_slug=SLUG,
                topic_slug=TOPIC,
                quiz_score=88,
                quiz_attempts=2,
                independent_score=75,
                mastery_version=1,
                time_spent_seconds=99,
                last_viewed_at=NOW,
            )
        )
        db.add(
            RoadmapAssessmentSession(
                id="immutable",
                user_id=owner,
                roadmap_slug=SLUG,
                mode="practice",
                question_ids=["unchanged"],
                question_snapshot={"keep": "FROZEN_PRIVATE"},
                draft={"answers": [{"question_id": "unchanged", "answer": "1/("}]},
                hint_usage={},
                started_at=NOW,
                expires_at=NOW + timedelta(hours=2),
            )
        )
        db.commit()
        before_progress = list(db.execute(select(RoadmapTopicProgress.__table__)))
        before_sessions = list(db.execute(select(RoadmapAssessmentSession.__table__)))
    assert put(client, initial, '{"score":100,"mastery":true}').status_code == 200
    client.get(URL)
    client.get(LIST)
    client.get("/api/roadmaps/data/export")
    with SessionLocal() as db:
        assert list(db.execute(select(RoadmapTopicProgress.__table__))) == before_progress
        assert list(db.execute(select(RoadmapAssessmentSession.__table__))) == before_sessions
        assert db.scalar(select(func.count()).select_from(RoadmapQuestionAttempt)) == 0


@pytest.mark.parametrize("existing", [False, True])
def test_database_constraints_and_real_separate_connection_cas_writers(tmp_path, existing):
    engine = create_engine(
        f"sqlite:///{(tmp_path / 'notes.sqlite3').as_posix()}",
        connect_args={"check_same_thread": False, "timeout": 10},
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, autoflush=False, expire_on_commit=False)
    try:
        with factory() as db:
            db.add(User(id=7, name="Owner", created_at=NOW))
            db.commit()
            db.add(LocalProfile(id=1, user_id=7))
            db.commit()
            reviewed = profile_notes.get_note(db, SLUG, TOPIC)
            if existing:
                reviewed = profile_notes.save_note(
                    db,
                    SLUG,
                    TOPIC,
                    text="Existing baseline",
                    revision=0,
                    expected_profile=identity(reviewed),
                    now=NOW,
                )
        barrier = Barrier(2)

        def writer(text):
            with factory() as db:
                barrier.wait(timeout=10)
                try:
                    return profile_notes.save_note(
                        db,
                        SLUG,
                        TOPIC,
                        text=text,
                        revision=reviewed["note"]["revision"],
                        expected_profile=identity(reviewed),
                        now=NOW,
                    )
                except HTTPException as problem:
                    return problem.status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(writer, ["First writer", "Second writer"]))
        successes = [r for r in results if isinstance(r, dict)]
        assert len(successes) == 1 and results.count(409) == 1
        winner = successes[0]
        with factory() as db:
            assert (
                profile_notes.save_note(
                    db,
                    SLUG,
                    TOPIC,
                    text=winner["note"]["text"],
                    revision=reviewed["note"]["revision"],
                    expected_profile=identity(reviewed),
                    now=NOW,
                )["note"]["revision"]
                == reviewed["note"]["revision"] + 1
            )
            assert db.scalar(select(func.count()).select_from(RoadmapLessonNote)) == 1
        for text, revision in [("x" * 4001, 1), ("valid", 0), ("valid", 2147483648)]:
            with factory() as db:
                db.add(
                    RoadmapLessonNote(
                        user_id=7,
                        roadmap_slug="probability",
                        topic_slug="sum-and-product-rules",
                        text=text,
                        revision=revision,
                        created_at=NOW,
                        updated_at=NOW,
                    )
                )
                with pytest.raises(IntegrityError):
                    db.commit()
    finally:
        engine.dispose()


def test_save_response_remains_bound_to_its_applied_version_if_a_later_writer_commits(
    client, monkeypatch
):
    initial = get(client, monkeypatch)
    original = Session.commit
    fired = False

    def commit_then_other_writer(db):
        nonlocal fired
        own_create = any(isinstance(row, RoadmapLessonNote) for row in db.new)
        original(db)
        if own_create and not fired:
            fired = True
            with SessionLocal() as other:
                profile_notes.save_note(
                    other,
                    SLUG,
                    TOPIC,
                    text="Later valid writer",
                    revision=1,
                    expected_profile=identity(initial),
                    now=NOW + timedelta(seconds=1),
                )

    monkeypatch.setattr(Session, "commit", commit_then_other_writer)
    response = put(client, initial, "This request's text")
    assert response.status_code == 200
    assert response.json()["note"]["text"] == "This request's text"
    assert response.json()["note"]["revision"] == 1
    current = client.get(URL).json()
    assert current["note"]["text"] == "Later valid writer" and current["note"]["revision"] == 2
    assert put(client, initial, "This request's text").status_code == 409
