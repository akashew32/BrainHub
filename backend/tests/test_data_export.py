"""Owned export fidelity, private-assignment exclusion and coherent read snapshots."""

import csv
import io
import json
from datetime import datetime, timedelta
from threading import Event, Thread
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, event, func, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool

from app.api import data as data_api
from app.db.base import (
    Attempt,
    Base,
    GameSession,
    RoadmapAssessmentSession,
    RoadmapBookmark,
    RoadmapQuestionAttempt,
    RoadmapQuestionNote,
    RoadmapTopicProgress,
    StudyPreferences,
    User,
    UserGameStats,
)
from app.db.session import SessionLocal
from app.services.data_export import _csv_cell, answer_csv, learning_export

NOW = datetime(2026, 11, 13, 8, 0)
SUBJECT = "probability"
TOPIC = "sum-and-product-rules"


def initialize(client, monkeypatch):
    monkeypatch.setattr(data_api, "utc_now", lambda: NOW)
    assert client.get("/api/roadmaps/bookmarks").status_code == 200
    with SessionLocal() as db:
        return db.scalar(select(User.id).order_by(User.id))


def add_owned_data(db, owner, tag):
    complete, active = str(uuid4()), str(uuid4())
    qid = tag + "-question"
    proof = {
        "submitted_steps": [
            {
                "step": 1,
                "text": "Assume n is an integer",
                "justification": "State the domain",
                "private": "PROOF_PRIVATE",
            }
        ],
        "expected_steps": [
            {"step": 1, "text": "Assume n is an integer", "justification": "State the domain"}
        ],
        "first_divergence": None,
        "correct_prefix_length": 1,
        "total_steps": 1,
        "explanation": "Every premise is established",
        "violated_dependencies": [],
        "private": "PROOF_PRIVATE",
    }
    common = dict(
        user_id=owner,
        roadmap_slug=SUBJECT,
        topic_slug=TOPIC,
        stage_index=0,
        question_ids=[qid],
        started_at=NOW - timedelta(minutes=5),
        expires_at=NOW + timedelta(hours=1),
        question_snapshot={"private": "SNAPSHOT_PRIVATE_" + tag},
        draft={
            "revision": 2,
            "answers": [{"question_id": qid, "answer": "26 * (", "private": "DRAFT_PRIVATE"}],
            "private": "DRAFT_PRIVATE",
        },
    )
    db.add(
        RoadmapAssessmentSession(
            id=complete,
            mode="practice",
            completed_at=NOW - timedelta(minutes=1),
            result={
                "score": 100,
                "passed": True,
                "correct": 1,
                "total": 1,
                "private": "RESULT_PRIVATE",
                "feedback": [
                    {
                        "question_id": qid,
                        "prompt": tag + " prompt",
                        "concept": "proof",
                        "correct": True,
                        "submitted_answer": [1],
                        "expected_answer": [1],
                        "solution": "Use the domain",
                        "topic_slug": TOPIC,
                        "proof_details": proof,
                        "private": "FEEDBACK_PRIVATE",
                    }
                ],
            },
            **common,
        )
    )
    db.add(RoadmapAssessmentSession(id=active, mode="exam", result=None, **common))
    db.add(
        RoadmapQuestionAttempt(
            user_id=owner,
            session_id=complete,
            roadmap_slug=SUBJECT,
            topic_slug=TOPIC,
            question_id=qid,
            concept=tag + " concept",
            answer="-1/2",
            correct=True,
            hints_used=None,
            created_at=NOW,
        )
    )
    db.add(
        RoadmapQuestionNote(
            user_id=owner,
            roadmap_slug=SUBJECT,
            question_id=qid,
            text=tag + " reflection λ\nsecond line",
            revision=2,
            created_at=NOW,
            updated_at=NOW,
        )
    )
    db.add(
        RoadmapTopicProgress(
            user_id=owner,
            roadmap_slug=SUBJECT,
            topic_slug=TOPIC,
            status="completed",
            quiz_score=100,
            independent_score=100,
            mastery_version=1,
            quiz_attempts=1,
            time_spent_seconds=40,
        )
    )
    db.add(
        StudyPreferences(
            user_id=owner, goal_minutes=20, session_minutes=10, revision=3, updated_at=NOW
        )
    )
    db.add(
        RoadmapBookmark(
            user_id=owner,
            roadmap_slug=SUBJECT,
            topic_slug=TOPIC,
            bookmarked=False,
            revision=4,
            updated_at=NOW,
        )
    )
    db.add(
        GameSession(
            id=str(uuid4()),
            user_id=owner,
            game_slug="mental-math",
            difficulty="medium",
            seed=8712365,
            state={"secret": "GAME_PRIVATE_" + tag},
        )
    )
    db.add(
        Attempt(
            user_id=owner,
            game_slug="mental-math",
            difficulty="medium",
            score=80,
            metrics={"accuracy": 75},
            created_at=NOW,
        )
    )
    db.add(
        UserGameStats(
            user_id=owner,
            game_slug="mental-math",
            attempts=1,
            best_score=80,
            average_score=80,
            total_duration_ms=1000,
        )
    )
    return complete, active


def test_empty_export_is_a_private_download_with_zero_counts_and_no_invented_preferences(
    client, monkeypatch
):
    owner = initialize(client, monkeypatch)
    result = client.get("/api/roadmaps/data/export")
    assert result.status_code == 200
    assert result.headers["cache-control"] == "private, no-store"
    assert result.headers["x-content-type-options"] == "nosniff"
    assert 'filename="brainhub-learning-2026-11-13.json"' in result.headers["content-disposition"]
    payload = result.json()
    assert payload["format"] == "brainhub-learning-data" and payload["version"] == 1
    assert payload["profile"]["id"] == owner
    assert payload["exported_at"] == "2026-11-13T08:00:00Z"
    assert all(value == 0 for value in payload["counts"].values())
    assert payload["data"]["preferences"] is None
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(StudyPreferences)) == 0


def test_archive_preserves_all_owned_learning_sections_and_completed_public_proof_feedback(
    client, monkeypatch
):
    owner = initialize(client, monkeypatch)
    with SessionLocal() as db:
        other = User(name="OTHER_PROFILE_PRIVATE")
        db.add(other)
        db.flush()
        complete, active = add_owned_data(db, owner, "OWNED")
        add_owned_data(db, other.id, "OTHER_PROFILE_PRIVATE")
        db.commit()
    result = client.get("/api/roadmaps/data/export?user_id=" + str(other.id))
    assert result.status_code == 200
    payload = result.json()
    assert payload["profile"]["id"] == owner
    assert payload["counts"] == dict(
        assessments=2,
        answers=1,
        progress=1,
        reflections=1,
        profile_lesson_notes=0,
        bookmarks=1,
        saved_bookmarks=0,
        game_attempts=1,
        game_sessions=1,
        game_stats=1,
    )
    text = json.dumps(payload, ensure_ascii=False)
    for secret in (
        "OTHER_PROFILE_PRIVATE",
        "SNAPSHOT_PRIVATE",
        "RESULT_PRIVATE",
        "FEEDBACK_PRIVATE",
        "PROOF_PRIVATE",
        "DRAFT_PRIVATE",
        "GAME_PRIVATE",
        "8712365",
    ):
        assert secret not in text
    sessions = {row["id"]: row for row in payload["data"]["assessments"]}
    assert sessions[active]["result"] is None
    feedback = sessions[complete]["result"]["feedback"][0]
    assert feedback["expected_answer"] == [1]
    assert feedback["proof_details"]["submitted_steps"] == [
        {"step": 1, "text": "Assume n is an integer", "justification": "State the domain"}
    ]
    assert payload["data"]["answers"][0]["hints_used"] is None
    assert payload["data"]["answers"][0]["answer"] == "-1/2"
    assert payload["data"]["reflections"][0]["text"] == "OWNED reflection λ\nsecond line"
    assert sessions[active]["draft"]["answers"] == [
        {"question_id": "OWNED-question", "answer": "26 * ("}
    ]
    assert "state" not in payload["data"]["game_sessions"][0]
    assert "seed" not in payload["data"]["game_sessions"][0]


@pytest.mark.parametrize("expired", [False, True])
def test_unfinished_assignments_never_export_private_answer_keys_even_with_stray_result_data(
    client, monkeypatch, expired
):
    owner = initialize(client, monkeypatch)
    with SessionLocal() as db:
        _, active = add_owned_data(db, owner, "OWNED")
        db.flush()
        row = db.get(RoadmapAssessmentSession, active)
        row.result = {
            "feedback": [
                {"question_id": "OWNED-question", "expected_answer": "UNREVEALED_PRIVATE_KEY"}
            ]
        }
        if expired:
            row.expires_at = NOW - timedelta(seconds=1)
        db.commit()
    payload = client.get("/api/roadmaps/data/export").json()
    assert "UNREVEALED_PRIVATE_KEY" not in json.dumps(payload)
    assert (
        next(row for row in payload["data"]["assessments"] if row["id"] == active)["result"] is None
    )


def test_csv_exports_only_owned_graded_answers_and_preserves_unknown_hint_counts(
    client, monkeypatch
):
    owner = initialize(client, monkeypatch)
    with SessionLocal() as db:
        add_owned_data(db, owner, "OWNED")
        other = User(name="Other")
        db.add(other)
        db.flush()
        add_owned_data(db, other.id, "OTHER_PRIVATE")
        own = db.scalar(
            select(RoadmapQuestionAttempt).where(RoadmapQuestionAttempt.user_id == owner)
        )
        own.concept = '=HYPERLINK("https://invalid.example")'
        db.commit()
    result = client.get("/api/roadmaps/data/answers.csv")
    assert result.status_code == 200 and result.headers["content-type"].startswith("text/csv")
    assert result.headers["cache-control"] == "private, no-store"
    assert ".csv" in result.headers["content-disposition"]
    rows = list(csv.DictReader(io.StringIO(result.text)))
    assert len(rows) == 1 and rows[0]["question_id"] == "OWNED-question"
    assert rows[0]["concept"].startswith("'=")
    assert rows[0]["hints_used"] == "" and rows[0]["correct"] == "true"
    assert json.loads(rows[0]["answer_json"]) == "-1/2"
    assert "OTHER_PRIVATE" not in result.text and "SNAPSHOT_PRIVATE" not in result.text


@pytest.mark.parametrize(
    "value", ["=1+1", " +SUM(1)", "-2", "@SUM(1)", "\tvalue", "\rvalue", "\nvalue"]
)
def test_spreadsheet_formula_cells_are_literal(value):
    assert _csv_cell(value) == "'" + value


def test_empty_csv_still_contains_a_useful_header():
    rows = list(csv.reader(io.StringIO(answer_csv({"data": {"answers": []}}))))
    assert len(rows) == 1 and "answer_json" in rows[0] and "hints_used" in rows[0]


def test_export_does_not_consume_pending_caller_changes(client, monkeypatch):
    owner = initialize(client, monkeypatch)
    with SessionLocal() as db:
        user = db.get(User, owner)
        user.name = "Uncommitted choice"
        with pytest.raises(HTTPException) as error:
            learning_export(db, owner, now=NOW)
        assert error.value.status_code == 409 and user in db.dirty
        assert user.name == "Uncommitted choice"


def test_nonfinite_legacy_json_fails_without_partial_download_or_data_changes(client, monkeypatch):
    owner = initialize(client, monkeypatch)
    with SessionLocal() as db:
        add_owned_data(db, owner, "OWNED")
        attempt = next(row for row in db.new if isinstance(row, Attempt))
        attempt.metrics = {"bad": float("nan")}
        db.commit()
    result = client.get("/api/roadmaps/data/export")
    assert result.status_code == 409 and "partial archive" in result.json()["detail"]
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Attempt)) == 1


def test_sqlite_export_is_one_snapshot_while_another_connection_commits(tmp_path):
    engine = create_engine(
        "sqlite:///" + str(tmp_path / "export.db"),
        poolclass=NullPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    with engine.connect() as connection:
        connection.exec_driver_sql("PRAGMA journal_mode=WAL")
    with Session(engine) as db:
        user = User(name="Snapshot owner")
        db.add(user)
        db.flush()
        owner = user.id
        db.add(
            RoadmapBookmark(
                user_id=owner,
                roadmap_slug=SUBJECT,
                topic_slug=TOPIC,
                bookmarked=False,
                revision=1,
                updated_at=NOW,
            )
        )
        db.commit()
    changed, failures = Event(), []
    started = False

    def write():
        try:
            with Session(engine) as db:
                row = db.scalar(select(RoadmapBookmark))
                row.bookmarked = True
                row.revision = 2
                db.commit()
        except Exception as error:
            failures.append(error)
        finally:
            changed.set()

    def after_first_read(connection, cursor, statement, parameters, context, many):
        nonlocal started
        if not started and statement.lstrip().startswith("SELECT users."):
            started = True
            Thread(target=write).start()
            assert changed.wait(5)

    event.listen(engine, "after_cursor_execute", after_first_read)
    try:
        with Session(engine) as caller:
            payload = learning_export(caller, owner, now=NOW)
        assert started and not failures
        assert payload["data"]["bookmarks"][0]["bookmarked"] is False
        assert payload["data"]["bookmarks"][0]["revision"] == 1
        with Session(engine) as db:
            assert db.scalar(select(RoadmapBookmark)).revision == 2
    finally:
        event.remove(engine, "after_cursor_execute", after_first_read)
        engine.dispose()
