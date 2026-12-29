from copy import deepcopy
from datetime import datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import func, select

from app.api import learning
from app.db.base import RoadmapAssessmentSession, RoadmapQuestionAttempt, RoadmapTopicProgress, User
from app.db.session import SessionLocal
from app.services.assessment_sessions import freeze_questions
from app.services.curriculum import questions_for

BASE = datetime(2026, 9, 1, 12)
NOW = BASE + timedelta(days=5)
SLUG = "probability"


def bank_question(stage=1, exam=False):
    return next(
        q for q in questions_for(SLUG).values() if q["stage_index"] == stage and q["exam"] is exam
    )


def seed(
    db, question, *, owner=1, attempt_owner=1, correct=False, at=BASE, snapshot=True, stale=False
):
    q = deepcopy(question)
    if stale:
        q["prompt"] += " changed historical wording"
    answer = deepcopy(q["answer"])
    if not correct:
        answer = "deliberately incorrect"
    sid = str(uuid4())
    session = RoadmapAssessmentSession(
        id=sid,
        user_id=owner,
        roadmap_slug=SLUG,
        topic_slug=q["topic_slug"],
        stage_index=q["stage_index"],
        mode="practice",
        question_ids=[q["id"]],
        question_snapshot=freeze_questions([q], mode="practice") if snapshot else None,
        hint_usage={},
        started_at=at - timedelta(minutes=1),
        completed_at=at,
        expires_at=at + timedelta(hours=2),
        result={
            "score": 100 if correct else 0,
            "passed": correct,
            "feedback": [
                {
                    "question_id": q["id"],
                    "submitted_answer": answer,
                    "correct": correct,
                    "expected_answer": q["answer"],
                    "prompt": q["prompt"],
                }
            ],
        },
    )
    db.add(session)
    db.flush()
    db.add(
        RoadmapQuestionAttempt(
            user_id=attempt_owner,
            session_id=sid,
            roadmap_slug=SLUG,
            topic_slug=q["topic_slug"],
            question_id=q["id"],
            concept=q["concept"],
            answer=answer,
            correct=correct,
            hints_used=0,
            created_at=at,
        )
    )
    return sid


@pytest.fixture
def clock(client, monkeypatch):
    clock = [NOW]
    monkeypatch.setattr(learning, "utc_now", lambda: clock[0])
    client.get("/api/stats")
    return clock


def start(client, filters=None, request_id=None):
    body = {"mode": "review"}
    if filters is not None:
        body["review_filters"] = filters
    if request_id is not None:
        body["request_id"] = request_id
    return client.post(f"/api/roadmaps/{SLUG}/assessments", json=body)


def test_filters_use_owned_compatible_due_practice_only_and_never_unseen_reserved_or_scheduled(
    client, clock
):
    q = bank_question()
    bank = list(questions_for(SLUG).values())
    scheduled = next(
        x for x in bank if x["stage_index"] == 1 and not x["exam"] and x["id"] != q["id"]
    )
    foreign = next(
        x
        for x in bank
        if x["stage_index"] == 1 and not x["exam"] and x["id"] not in {q["id"], scheduled["id"]}
    )
    stale = next(
        x
        for x in bank
        if x["stage_index"] == 1
        and not x["exam"]
        and x["id"] not in {q["id"], scheduled["id"], foreign["id"]}
    )
    with SessionLocal() as db:
        db.add(User(id=2, name="Other"))
        db.flush()
        seed(db, q)
        seed(db, bank_question(0))
        seed(db, bank_question(exam=True))
        seed(db, scheduled, correct=True, at=NOW - timedelta(hours=1))
        seed(db, foreign, owner=2, attempt_owner=1)
        seed(db, stale, stale=True)
        db.commit()
    response = start(client, {"stage_index": 1})
    assert response.status_code == 201, response.text
    session = response.json()
    assert [x["id"] for x in session["questions"]] == [q["id"]]
    assert session["stage_index"] is None and session["scope"] == "roadmap"
    assert session["review_selection"]["filters"] == {"stage_index": 1}
    assert session["review_selection"]["label"] == "Stage 2"
    assert session["review_selection"]["question_count"] == 1
    assert all(
        "answer" not in x and "solution" not in x and "proof_dependencies" not in x
        for x in session["questions"]
    )


@pytest.mark.parametrize(
    "filters",
    [
        {"stage_index": True},
        {"stage_index": 1.0},
        {"stage_index": 9},
        {"topic_slug": "missing"},
        {"concept": "missing"},
        {"concept": " "},
        {"answer": 1},
        {"stage_index": None, "concept": []},
        {"topic_slug": ""},
    ],
)
def test_strict_canonical_filter_validation(client, clock, filters):
    assert start(client, filters).status_code == 422


def test_topic_concept_and_stage_must_be_canonical_intersection(client, clock):
    q = bank_question()
    assert start(client, {"stage_index": 0, "topic_slug": q["topic_slug"]}).status_code == 422
    with SessionLocal() as db:
        seed(db, q)
        db.commit()
    filters = {"stage_index": 1, "topic_slug": q["topic_slug"], "concept": q["concept"]}
    assert start(client, filters).status_code == 201
    assert (
        client.post(
            f"/api/roadmaps/{SLUG}/assessments", json={"mode": "practice", "review_filters": {}}
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/api/roadmaps/{SLUG}/assessments",
            json={"mode": "review", "stage_index": 1, "review_filters": {"stage_index": 1}},
        ).status_code
        == 422
    )


def test_no_due_compatible_evidence_returns_conflict_instead_of_unseen_fallback(client, clock):
    q = bank_question()
    with SessionLocal() as db:
        seed(db, q, stale=True)
        db.commit()
    assert start(client, {"stage_index": 1}).status_code == 409


def test_replay_freezes_filters_selection_and_metadata_through_expiry_and_catalog_withdrawal(
    client, clock, monkeypatch
):
    q = bank_question()
    rid = str(uuid4())
    with SessionLocal() as db:
        seed(db, q)
        db.commit()
    first = start(client, {"topic_slug": q["topic_slug"]}, rid).json()
    assert first["review_selection"]["label"].startswith("Stage 2")
    assert first["stage_index"] is None
    assert start(client, {"stage_index": 1}, rid).status_code == 409
    assert start(client, None, rid).status_code == 409
    clock[0] += timedelta(hours=3)
    monkeypatch.setattr(learning, "curriculum", lambda: {})
    replay = start(client, {"topic_slug": q["topic_slug"]}, rid)
    assert replay.status_code == 200
    recovered = replay.json()
    assert recovered["id"] == first["id"] and recovered["state"] == "expired"
    assert (
        recovered["questions"] == first["questions"]
        and recovered["review_selection"] == first["review_selection"]
    )
    assert (
        client.get(f"/api/roadmaps/assessments/{first['id']}").json()["review_selection"]
        == first["review_selection"]
    )


def test_legacy_unfiltered_review_context_and_empty_filter_replay_remain_unchanged(client, clock):
    q = bank_question()
    rid = str(uuid4())
    with SessionLocal() as db:
        seed(db, q)
        db.commit()
    session = start(client, None, rid).json()
    assert "review_selection" not in session and session["stage_index"] is None
    assert start(client, {}, rid).json()["id"] == session["id"]


def test_focused_completion_does_not_award_mastery_or_unlock_stage_exam(client, clock):
    q = bank_question()
    with SessionLocal() as db:
        seed(db, q)
        db.commit()
    session = start(client, {"concept": q["concept"]}).json()
    response = client.post(
        f"/api/roadmaps/assessments/{session['id']}/submit",
        json={
            "answers": [
                {
                    "question_id": question["id"],
                    "answer": questions_for(SLUG)[question["id"]]["answer"],
                }
                for question in session["questions"]
            ]
        },
    )
    assert response.status_code == 200, response.text
    assert response.json()["progress"] is None
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(RoadmapTopicProgress)) == 0
    assert (
        client.post(
            f"/api/roadmaps/{SLUG}/assessments", json={"mode": "exam", "stage_index": 1}
        ).status_code
        == 409
    )


def test_history_recovery_and_export_project_only_frozen_public_scope_metadata(client, clock):
    q = bank_question()
    with SessionLocal() as db:
        seed(db, q, snapshot=False)
        db.commit()
    session = start(client, {"stage_index": 1}).json()
    with SessionLocal() as db:
        row = db.get(RoadmapAssessmentSession, session["id"])
        snapshot = deepcopy(row.question_snapshot)
        snapshot["review_selection"]["private_answer_key"] = "do-not-project"
        snapshot["review_selection"]["filters"]["private"] = "do-not-project"
        row.question_snapshot = snapshot
        db.commit()
    recovered = client.get(f"/api/roadmaps/assessments/{session['id']}").json()
    assert recovered["review_selection"] == session["review_selection"]
    history = client.get("/api/roadmaps/assessment-sessions?state=all").json()
    assert (
        next(item for item in history["items"] if item["id"] == session["id"])["review_selection"]
        == session["review_selection"]
    )
    from app.services.data_export import _assessment

    with SessionLocal() as db:
        exported = _assessment(db.get(RoadmapAssessmentSession, session["id"]), NOW)
        assert exported["review_selection"] == session["review_selection"]
        assert "question_snapshot" not in exported
        db.add(User(id=2, name="Other"))
        db.flush()
        foreign = RoadmapAssessmentSession(
            id=str(uuid4()),
            user_id=2,
            roadmap_slug=SLUG,
            mode="review",
            question_ids=[q["id"]],
            question_snapshot=freeze_questions([q], mode="review"),
            hint_usage={},
            started_at=BASE,
            expires_at=NOW + timedelta(hours=1),
        )
        db.add(foreign)
        db.commit()
        foreign_id = foreign.id
    assert client.get(f"/api/roadmaps/assessments/{foreign_id}").status_code == 404


def test_damaged_scope_fails_replay_closed_but_does_not_break_history_or_owned_export(
    client, clock
):
    q = bank_question()
    with SessionLocal() as db:
        seed(db, q)
        db.commit()
    rid = str(uuid4())
    session = start(client, {"stage_index": 1}, rid).json()
    with SessionLocal() as db:
        row = db.get(RoadmapAssessmentSession, session["id"])
        snapshot = deepcopy(row.question_snapshot)
        snapshot["review_selection"]["question_count"] = 99
        row.question_snapshot = snapshot
        db.commit()
    assert start(client, {"stage_index": 1}, rid).status_code == 409
    assert client.get(f"/api/roadmaps/assessments/{session['id']}").status_code == 409
    history = client.get("/api/roadmaps/assessment-sessions?state=all")
    assert history.status_code == 200
    item = next(item for item in history.json()["items"] if item["id"] == session["id"])
    assert item["review_selection_unavailable"] is True and item["open_url"] is None
    from app.services.data_export import _assessment

    with SessionLocal() as db:
        exported = _assessment(db.get(RoadmapAssessmentSession, session["id"]), NOW)
        assert exported["review_selection_unavailable"] is True
        assert "review_selection" not in exported and "question_snapshot" not in exported
