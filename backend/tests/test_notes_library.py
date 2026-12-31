"""Passive note discovery preserves identity, exact text and pending caller work."""

from contextlib import contextmanager
from datetime import datetime

import pytest
from fastapi import HTTPException
from sqlalchemy import event, func, select
from sqlalchemy.exc import OperationalError

from app.api import profile_notes as note_api
from app.db.base import (
    LocalProfile,
    RoadmapAssessmentSession,
    RoadmapLessonNote,
    RoadmapQuestionAttempt,
    RoadmapTopicProgress,
    User,
)
from app.db.session import SessionLocal, engine
from app.services.profile_notes import list_notes

URL = "/api/roadmaps/profile-notes"
PASSIVE = URL + "?existing_only=true"
NOW = datetime(2026, 11, 15, 12)
TEXT = "  λ\r\n\tExact 🧠 <script>literal</script>  "


@contextmanager
def read_only_sql():
    writes = []
    commits = []

    def statement(connection, cursor, sql, parameters, context, executemany):
        del connection, cursor, parameters, context, executemany
        if sql.lstrip().split()[0].upper() in {
            "INSERT",
            "UPDATE",
            "DELETE",
            "REPLACE",
            "CREATE",
            "DROP",
            "ALTER",
        }:
            writes.append(sql)

    def committed(connection):
        del connection
        commits.append(True)

    event.listen(engine, "before_cursor_execute", statement)
    event.listen(engine, "commit", committed)
    try:
        yield
        assert writes == []
        assert commits == []
    finally:
        event.remove(engine, "before_cursor_execute", statement)
        event.remove(engine, "commit", committed)


def counts():
    with SessionLocal() as db:
        return {
            model.__tablename__: db.scalar(select(func.count()).select_from(model))
            for model in (
                User,
                LocalProfile,
                RoadmapLessonNote,
                RoadmapTopicProgress,
                RoadmapQuestionAttempt,
                RoadmapAssessmentSession,
            )
        }


def note(owner, slug, topic, text=TEXT):
    return RoadmapLessonNote(
        user_id=owner,
        roadmap_slug=slug,
        topic_slug=topic,
        text=text,
        revision=3,
        created_at=NOW,
        updated_at=NOW,
    )


def test_passive_first_views_never_create_an_identity_note_or_learning_record(client):
    before = counts()
    with read_only_sql():
        for _ in range(3):
            response = client.get(PASSIVE)
            assert response.status_code == 200
            assert response.headers["cache-control"] == "private, no-store"
            assert response.json() == {
                "version": 1,
                "profile_state": "uninitialized",
                "profile": None,
                "items": [],
            }
    assert counts() == before and all(value == 0 for value in before.values())


def test_unmapped_existing_users_and_their_notes_are_not_inferred_as_owned(client):
    with SessionLocal() as db:
        unrelated = User(name="Unrelated owner")
        db.add(unrelated)
        db.flush()
        db.add(note(unrelated.id, "probability", "stars-and-bars", "Never infer this owner"))
        db.commit()
    before = counts()
    with read_only_sql():
        response = client.get(PASSIVE)
    assert response.json()["profile_state"] == "uninitialized"
    assert "Never infer this owner" not in response.text
    assert counts() == before


def test_passive_list_returns_only_mapped_owner_exact_shared_and_archived_notes(client):
    with SessionLocal() as db:
        other, owner = User(name="Other"), User(name="Canonical owner")
        db.add_all([other, owner])
        db.flush()
        owner_id = owner.id
        db.add(LocalProfile(id=1, user_id=owner_id))
        db.add_all(
            [
                note(other.id, "probability", "stars-and-bars", "OTHER USER PRIVATE"),
                note(owner_id, "probability", "stars-and-bars"),
                note(owner_id, "discrete-math", "stars-and-bars", ""),
                note(owner_id, "retired-subject", "retired-topic", "Archived owned text"),
            ]
        )
        db.commit()
    before = counts()
    with read_only_sql():
        response = client.get(PASSIVE)
    body = response.json()
    assert response.status_code == 200 and body["profile_state"] == "available"
    assert body["profile"]["id"] == owner_id
    assert {item["lesson_id"]: item["text"] for item in body["items"]} == {
        "probability:stars-and-bars": TEXT,
        "discrete-math:stars-and-bars": "",
        "retired-subject:retired-topic": "Archived owned text",
    }
    assert all(item["exists"] and item["revision"] == 3 for item in body["items"])
    assert "OTHER USER PRIVATE" not in response.text
    assert counts() == before


@pytest.mark.parametrize("query", ["", "?existing_only=false"])
def test_default_list_keeps_legacy_bootstrap_and_response_shape(client, query):
    response = client.get(URL + query)
    assert response.status_code == 200
    assert set(response.json()) == {"version", "profile", "items"}
    assert response.json()["items"] == []
    state = counts()
    assert state["users"] == state["local_profiles"] == 1
    with read_only_sql():
        passive = client.get(PASSIVE).json()
    assert (
        passive["profile_state"] == "available" and passive["profile"] == response.json()["profile"]
    )
    assert passive["items"] == [] and counts() == state


@pytest.mark.parametrize("pending", ["new", "dirty", "deleted"])
def test_passive_service_rejects_pending_caller_work_without_autoflush_or_replacement(
    client, pending
):
    client.get(URL)
    with SessionLocal() as db:
        owner = db.scalar(select(User))
        saved = note(owner.id, "probability", "stars-and-bars")
        db.add(saved)
        db.commit()
        row = db.scalar(select(RoadmapLessonNote))
        if pending == "new":
            extra = User(name="Pending caller")
            db.add(extra)
        elif pending == "dirty":
            row.text = "Unflushed caller text"
        else:
            db.delete(row)
        with read_only_sql(), pytest.raises(HTTPException) as problem:
            list_notes(db, existing_only=True)
        assert problem.value.status_code == 409
        assert db.in_transaction()
        if pending == "new":
            assert extra in db.new and extra.id is None
        elif pending == "dirty":
            assert row in db.dirty and row.text == "Unflushed caller text"
        else:
            assert row in db.deleted


def test_passive_sql_failure_is_private_unknown_and_never_echoes_driver_note_text(
    client, monkeypatch
):
    def broken(*args, **kwargs):
        raise OperationalError("PRIVATE NOTE DRIVER TEXT", {}, Exception("secret"))

    monkeypatch.setattr(note_api, "list_notes", broken)
    before = counts()
    with read_only_sql():
        response = client.get(PASSIVE)
    assert response.status_code == 503 and response.headers["cache-control"] == "private, no-store"
    assert "unknown" in response.json()["detail"]
    assert "PRIVATE NOTE DRIVER TEXT" not in response.text and "secret" not in response.text
    assert counts() == before


def test_invalid_passive_query_cannot_fall_back_to_bootstrap(client):
    with read_only_sql():
        response = client.get(URL + "?existing_only=not-a-boolean")
    assert response.status_code == 422 and response.headers["cache-control"] == "private, no-store"
    assert response.json()["detail"][0]["loc"] == ["query", "existing_only"]
    assert counts()["users"] == counts()["local_profiles"] == 0
