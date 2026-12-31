"""Real aggregate coverage requests reuse current owned full-practice evidence."""

import json
from datetime import datetime, timedelta
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import OperationalError

from app.api import learning
from app.api import stage_coverage as coverage_api
from app.db.base import (
    Base,
    LocalProfile,
    RoadmapAssessmentSession,
    RoadmapQuestionAttempt,
    RoadmapTopicProgress,
    User,
)
from app.db.session import SessionLocal
from app.services import question_forms
from app.services import stage_coverage as coverage
from app.services.assessment_sessions import freeze_questions
from app.services.curriculum import questions_for, stage_for

NOW = datetime(2027, 1, 10, 12)


@pytest.fixture(autouse=True)
def clock(monkeypatch):
    monkeypatch.setattr(coverage_api, "utc_now", lambda: NOW)
    monkeypatch.setattr(learning, "utc_now", lambda: NOW)


def snapshot():
    with SessionLocal() as db:
        return {
            table.name: db.scalar(select(func.count()).select_from(table))
            for table in Base.metadata.sorted_tables
        }


def get(client):
    response = client.get("/api/roadmaps/coverage")
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "private, no-store"
    return response.json()


def selected(data, slug="probability", index=2):
    return next(item for item in data["roadmaps"] if item["slug"] == slug)["stages"][index]


def seed(
    db,
    *,
    index=2,
    lesson_index=0,
    owner=1,
    row_owner=None,
    mode="practice",
    hints=0,
    tracked=True,
    wrong=False,
    rows=8,
    future=False,
):
    lesson = stage_for("probability", index)["lessons"][lesson_index]
    bank = questions_for("probability")
    questions = [bank[q["id"]] for q in lesson["questions"] if not q["exam"]]
    frozen = freeze_questions(questions, mode=mode)
    if wrong:
        frozen["questions"][0]["definition"]["prompt"] += " Previous released wording."
    recorded = NOW + timedelta(seconds=1) if future else NOW - timedelta(minutes=1)
    session = RoadmapAssessmentSession(
        id=str(uuid4()),
        user_id=owner,
        roadmap_slug="probability",
        stage_index=index,
        topic_slug=lesson["topic_slug"],
        mode=mode,
        question_ids=[q["id"] for q in questions],
        question_snapshot=frozen,
        hint_usage={q["id"]: hints for q in questions} if tracked else None,
        started_at=NOW - timedelta(hours=1),
        expires_at=NOW + timedelta(hours=1),
        completed_at=recorded,
        result={
            "score": 100,
            "independent_score": 100,
            "passed": True,
            "feedback": [
                {
                    "question_id": q["id"],
                    "prompt": q["prompt"],
                    "submitted_answer": q["answer"],
                    "expected_answer": q["answer"],
                }
                for q in questions
            ],
        },
    )
    db.add(session)
    db.flush()
    for q in questions[:rows]:
        db.add(
            RoadmapQuestionAttempt(
                user_id=owner if row_owner is None else row_owner,
                session_id=session.id,
                roadmap_slug="probability",
                topic_slug=lesson["topic_slug"],
                question_id=q["id"],
                concept=q["concept"],
                answer=q["answer"],
                correct=True,
                hints_used=hints if tracked else None,
                created_at=recorded,
            )
        )
    return session


def complete(client, index, lesson):
    started = client.post(
        "/api/roadmaps/probability/assessments",
        json={"mode": "practice", "stage_index": index, "topic_slug": lesson["topic_slug"]},
    )
    assert started.status_code == 201, started.text
    session = started.json()
    bank = questions_for("probability")
    result = client.post(
        f"/api/roadmaps/assessments/{session['id']}/submit",
        json={
            "answers": [
                {"question_id": q["id"], "answer": bank[q["id"]]["answer"]}
                for q in session["questions"]
            ]
        },
    )
    assert result.status_code == 200 and result.json()["independent_score"] == 100


def test_passive_first_view_has_all_fifty_stages_and_does_not_create_identity_or_evidence(client):
    before = snapshot()
    data = get(client)
    assert snapshot() == before
    assert data["profile_state"] == "uninitialized"
    assert (
        data["basis"] == "owned_current_full_practice"
        and data["generated_at"] == NOW.isoformat() + "Z"
    )
    assert len(data["roadmaps"]) == 5
    stages = [stage for subject in data["roadmaps"] for stage in subject["stages"]]
    assert len(stages) == 50 and sum(stage["availability"] == "authored" for stage in stages) == 15
    assert sum(len(stage["topic_slugs"]) for stage in stages) == 300
    for stage in stages:
        assert stage["readiness"] is None
        assert stage["readiness_state"] == (
            "profile_needed" if stage["availability"] == "authored" else "not_applicable"
        )
        assert (stage["exam_url"] is None) == (stage["availability"] == "outline")


def test_existing_owner_and_one_time_snapshot_are_passed_to_the_same_readiness_function(
    client, monkeypatch
):
    client.get("/api/stats")
    original = coverage.readiness_for_stage
    calls = []

    def observe(db, owner, slug, *, stage_index, now):
        calls.append((owner, slug, stage_index, now))
        return original(db, owner, slug, stage_index=stage_index, now=now)

    monkeypatch.setattr(coverage, "readiness_for_stage", observe)
    before = snapshot()
    data = get(client)
    assert snapshot() == before and data["profile_state"] == "available"
    assert len(calls) == 15 and {owner for owner, _, _, _ in calls} == {1}
    assert {index for _, _, index, _ in calls} == {0, 1, 2}
    assert all(now is calls[0][3] for *_, now in calls)
    for slug in [item["slug"] for item in data["roadmaps"]]:
        for index in range(3):
            direct = client.get(f"/api/roadmaps/{slug}/exam-readiness?stage_index={index}").json()
            assert selected(data, slug, index)["readiness"] == direct


def test_three_stage_real_practice_qualifies_only_its_own_stage_and_preserves_browsing(client):
    for index in [0, 1]:
        for lesson in stage_for("probability", index)["lessons"]:
            complete(client, index, lesson)
    first = get(client)
    assert [selected(first, index=i)["readiness"]["eligible"] for i in range(3)] == [
        True,
        True,
        False,
    ]
    assert selected(first)["readiness"]["ready_lessons"] == 0
    assert selected(first)["exam_url"] == "/roadmaps/probability/exam?stage=3"
    for lesson in stage_for("probability", 2)["lessons"]:
        complete(client, 2, lesson)
    later = get(client)
    assert [selected(later, index=i)["readiness"]["eligible"] for i in range(3)] == [
        True,
        True,
        True,
    ]
    exam = client.post(
        "/api/roadmaps/probability/assessments", json={"mode": "exam", "stage_index": 2}
    )
    assert exam.status_code == 201
    assert selected(later, index=3)["availability"] == "outline"


def test_assisted_untracked_stale_and_forged_cache_evidence_stays_distinct(client):
    client.get("/api/stats")
    with SessionLocal() as db:
        seed(db, lesson_index=0, hints=1)
        seed(db, lesson_index=1, mode="diagnostic")
        seed(db, lesson_index=2)
        seed(db, lesson_index=3, wrong=True)
        seed(db, lesson_index=4, tracked=False)
        lesson = stage_for("probability", 2)["lessons"][5]
        db.add(
            RoadmapTopicProgress(
                user_id=1,
                roadmap_slug="probability",
                topic_slug=lesson["topic_slug"],
                mastery_version=1,
                status="completed",
                quiz_score=100,
                independent_score=100,
            )
        )
        db.commit()
    result = selected(get(client))["readiness"]
    assert [lesson["status"] for lesson in result["lessons"]] == [
        "independent_needed",
        "practice_needed",
        "ready",
        "outdated",
        "untracked",
        "practice_needed",
    ]
    assert [lesson["best_independent_score"] for lesson in result["lessons"]] == [
        0,
        None,
        100,
        None,
        None,
        None,
    ]
    assert result["ready_lessons"] == 1 and not result["eligible"]


@pytest.mark.parametrize(
    "options",
    [{"mode": "study"}, {"mode": "review"}, {"rows": 7}, {"future": True}, {"row_owner": 2}],
)
def test_incomplete_nonpractice_future_and_foreign_rows_never_qualify(client, options):
    client.get("/api/stats")
    with SessionLocal() as db:
        db.add(User(id=2, name="foreign"))
        db.flush()
        seed(db, **options)
        db.commit()
    result = selected(get(client))["readiness"]
    assert not result["eligible"] and result["ready_lessons"] == 0
    assert result["lessons"][0]["best_independent_score"] is None


def test_canonical_owner_is_used_without_falling_back_to_oldest_or_query_claim(client):
    with SessionLocal() as db:
        db.add_all([User(id=1, name="foreign"), User(id=2, name="owner")])
        db.flush()
        db.add(LocalProfile(id=1, user_id=2))
        seed(db, owner=1)
        db.commit()
    response = client.get("/api/roadmaps/coverage?user_id=1")
    assert response.status_code == 200
    result = selected(response.json())["readiness"]
    assert result["ready_lessons"] == 0 and result["lessons"][0]["completed_attempts"] == 0
    encoded = json.dumps(response.json())
    for question in questions_for("probability").values():
        assert question["id"] not in encoded and question["prompt"] not in encoded
    assert '"user_id"' not in encoded and '"answer"' not in encoded and '"solution"' not in encoded


def test_one_broken_practice_bank_keeps_authored_availability_and_unknown_readiness(
    client, monkeypatch
):
    client.get("/api/stats")
    original = question_forms._read_forms
    monkeypatch.setattr(
        question_forms,
        "_read_forms",
        lambda path, *args: (
            {"invalid": True} if path.name == "probability-stage-2.json" else original(path, *args)
        ),
    )
    data = get(client)
    broken = selected(data, index=1)
    assert broken["availability"] == "authored" and broken["readiness_state"] == "unavailable"
    assert broken["readiness"] is None and broken["error"]
    assert (
        selected(data, index=0)["readiness_state"]
        == selected(data, index=2)["readiness_state"]
        == "available"
    )


def test_publication_failure_returns_private_unavailable_instead_of_outlines(client, monkeypatch):
    def unavailable():
        raise HTTPException(503, "The published mathematics curriculum is unavailable.")

    monkeypatch.setattr(coverage, "curriculum", unavailable)
    response = client.get("/api/roadmaps/coverage")
    assert response.status_code == 503 and response.headers["cache-control"] == "private, no-store"
    assert "roadmaps" not in response.json() and "outline" not in response.text


def test_dangling_profile_is_unavailable_and_never_selects_another_user(client):
    with SessionLocal() as db:
        db.add(User(id=1, name="unrelated"))
        db.add(LocalProfile(id=1, user_id=999))
        db.commit()
    before = snapshot()
    response = client.get("/api/roadmaps/coverage")
    assert response.status_code == 503 and response.headers["cache-control"] == "private, no-store"
    assert snapshot() == before


@pytest.mark.parametrize("mutation", ["json", "subject", "published_topic", "outline_topic"])
def test_invalid_or_mixed_publication_catalog_fails_before_claiming_outlines(
    client, monkeypatch, tmp_path, mutation
):
    data = json.loads(coverage.CATALOG_PATH.read_text(encoding="utf-8"))
    if mutation == "subject":
        data["roadmaps"]["unreviewed"] = data["roadmaps"].pop("probability")
    elif mutation == "published_topic":
        data["roadmaps"]["probability"][0] = "changed-published-topic"
    elif mutation == "outline_topic":
        data["roadmaps"]["probability"][-1] = "invalid:topic"
    path = tmp_path / "catalog.json"
    path.write_text("{" if mutation == "json" else json.dumps(data), encoding="utf-8")
    monkeypatch.setattr(coverage, "CATALOG_PATH", path)
    response = client.get("/api/roadmaps/coverage")
    assert response.status_code == 503 and response.headers["cache-control"] == "private, no-store"
    assert "roadmaps" not in response.json()


def test_database_outage_returns_unknown_private_error_without_raw_owner_or_sql(
    client, monkeypatch
):
    def unavailable(_db):
        raise OperationalError("private-owner-query", {}, Exception("private-owner-data"))

    monkeypatch.setattr(coverage_api, "read_local_user", unavailable)
    response = client.get("/api/roadmaps/coverage")
    assert response.status_code == 503 and response.headers["cache-control"] == "private, no-store"
    assert "private-owner" not in response.text and "roadmaps" not in response.json()
