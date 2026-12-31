"""Independent stage-order scenarios through the real owned assessment API."""

import copy
from datetime import datetime, timedelta
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import func, select

from app.api import learning
from app.api import study as study_api
from app.db.base import RoadmapAssessmentSession, RoadmapQuestionAttempt, RoadmapTopicProgress, User
from app.db.session import SessionLocal
from app.services import study
from app.services.assessment_sessions import freeze_questions
from app.services.curriculum import questions_for, stage_for, stages_for

NOW = datetime(2026, 12, 11, 12)
SUBJECT = "probability"


@pytest.fixture(autouse=True)
def clock(monkeypatch):
    monkeypatch.setattr(learning, "utc_now", lambda: NOW)
    monkeypatch.setattr(study_api, "utc_now", lambda: NOW)


def plan(client):
    response = client.get(f"/api/roadmaps/study-plan?roadmap_slug={SUBJECT}&budget_minutes=5")
    assert response.status_code == 200, response.text
    return response.json()


def guidance(client):
    return next(subject for subject in plan(client)["subjects"] if subject["slug"] == SUBJECT)[
        "guidance"
    ]


def start(client, *, mode="study", stage=0, topic=None, **extra):
    payload = {"mode": mode, "stage_index": stage, **extra}
    if mode == "study":
        payload["budget_minutes"] = 5
    if topic:
        payload["topic_slug"] = topic
    response = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload)
    assert response.status_code == 201, response.text
    return response.json(), payload


def complete(client, session):
    bank = questions_for(SUBJECT)
    response = client.post(
        f"/api/roadmaps/assessments/{session['id']}/submit",
        json={
            "answers": [
                {"question_id": item["id"], "answer": bank[item["id"]]["answer"]}
                for item in session["questions"]
            ]
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def qualify_stage(client, index):
    for lesson in stage_for(SUBJECT, index)["lessons"]:
        session, _ = start(client, mode="practice", stage=index, topic=lesson["topic_slug"])
        assert complete(client, session)["independent_score"] == 100


def seed_set(
    db,
    *,
    index=0,
    owner=1,
    row_owner=None,
    legacy=False,
    tracked=True,
    rows=8,
    mode="practice",
    correct=True,
):
    lesson = stage_for(SUBJECT, index)["lessons"][0]
    bank = questions_for(SUBJECT)
    questions = [bank[item["id"]] for item in lesson["questions"] if not item["exam"]]
    answers = [question["answer"] for question in questions]
    session = RoadmapAssessmentSession(
        id=str(uuid4()),
        user_id=owner,
        roadmap_slug=SUBJECT,
        topic_slug=lesson["topic_slug"],
        stage_index=index,
        mode=mode,
        question_ids=[question["id"] for question in questions],
        question_snapshot=None if legacy else freeze_questions(questions, mode=mode),
        hint_usage={} if tracked else None,
        started_at=NOW - timedelta(hours=1),
        completed_at=NOW - timedelta(minutes=1),
        expires_at=NOW + timedelta(hours=1),
        result={
            "score": 100,
            "independent_score": 100,
            "passed": True,
            "independent_passed": True,
            "feedback": [
                {
                    "question_id": question["id"],
                    "prompt": question["prompt"],
                    "submitted_answer": answer,
                    "expected_answer": question["answer"],
                    "correct": correct,
                }
                for question, answer in zip(questions, answers, strict=True)
            ],
        },
    )
    db.add(session)
    db.flush()
    for question, answer in list(zip(questions, answers, strict=True))[:rows]:
        db.add(
            RoadmapQuestionAttempt(
                user_id=owner if row_owner is None else row_owner,
                session_id=session.id,
                roadmap_slug=SUBJECT,
                topic_slug=lesson["topic_slug"],
                question_id=question["id"],
                concept=question["concept"],
                answer=answer,
                correct=correct,
                hints_used=0 if tracked else None,
                created_at=NOW - timedelta(minutes=1),
            )
        )
    return session


def test_initial_guidance_is_private_readonly_answer_free_and_advisory(client):
    result = guidance(client)
    assert result["basis"] == "owned_current_full_practice" and result["pass_score"] == 75
    assert result["focus_stage_index"] == 0
    assert [
        (stage["stage_index"], stage["ready_lessons"], len(stage["lessons"]))
        for stage in result["stages"]
    ] == [(stage["stage_index"], 0, len(stage["lessons"])) for stage in stages_for(SUBJECT)]
    assert result["stages"][0]["readiness_url"] == f"/roadmaps/{SUBJECT}/exam"
    assert result["stages"][1]["readiness_url"] == f"/roadmaps/{SUBJECT}/exam?stage=2"
    for stage in result["stages"]:
        index = stage["stage_index"]
        suffix = f"?stage={index + 1}" if index else ""
        assert stage["readiness_url"] == f"/roadmaps/{SUBJECT}/exam{suffix}"
    assert "leaves every lesson available to browse" in result["notice"]

    def check(value):
        if isinstance(value, dict):
            assert not {
                "answer",
                "expected_answer",
                "prompt",
                "hints",
                "choices",
                "proof_dependencies",
                "question_id",
            }.intersection(value)
            for child in value.values():
                check(child)
        elif isinstance(value, list):
            for child in value:
                check(child)

    check(result)
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(RoadmapAssessmentSession)) == 0
        assert db.scalar(select(func.count()).select_from(RoadmapQuestionAttempt)) == 0
    advanced = stage_for(SUBJECT, 1)["lessons"][0]["topic_slug"]
    assert start(client, mode="practice", stage=1, topic=advanced)[0]["stage_index"] == 1


def test_full_independent_first_stage_moves_new_learning_across_the_actual_stage_boundary(client):
    qualify_stage(client, 0)
    result = guidance(client)
    assert result["focus_stage_index"] == 1
    assert result["stages"][0]["ready_lessons"] == 6 and result["stages"][0]["lessons"] == []
    assert result["stages"][1]["ready_lessons"] == 0
    session, _ = start(client)
    bank = questions_for(SUBJECT)
    assert all(bank[item["id"]]["stage_index"] == 1 for item in session["questions"])
    assert all(item["selection_reason"]["code"] == "next" for item in session["questions"])
    assert session["scope"] == "roadmap" and session["stage_index"] is None


def test_due_advanced_recall_keeps_its_physical_form_before_earlier_stage_gap_work(client):
    client.get("/api/stats")
    bank = questions_for(SUBJECT)
    question = next(
        item
        for item in bank.values()
        if item["stage_index"] == 1 and not item["exam"] and item["kind"] == "number"
    )
    wrong = question["answer"] + 1
    with SessionLocal() as db:
        session = RoadmapAssessmentSession(
            id=str(uuid4()),
            user_id=1,
            roadmap_slug=SUBJECT,
            topic_slug=None,
            stage_index=0,
            mode="review",
            question_ids=[question["id"]],
            question_snapshot=freeze_questions([question], mode="review"),
            hint_usage={},
            started_at=NOW - timedelta(hours=1),
            completed_at=NOW - timedelta(minutes=1),
            expires_at=NOW + timedelta(hours=1),
            result={
                "feedback": [
                    {
                        "question_id": question["id"],
                        "submitted_answer": wrong,
                        "expected_answer": question["answer"],
                        "correct": False,
                        "prompt": question["prompt"],
                    }
                ]
            },
        )
        db.add(session)
        db.flush()
        db.add(
            RoadmapQuestionAttempt(
                user_id=1,
                session_id=session.id,
                roadmap_slug=SUBJECT,
                topic_slug=question["topic_slug"],
                question_id=question["id"],
                concept=question["concept"],
                answer=wrong,
                correct=False,
                hints_used=0,
                created_at=NOW - timedelta(minutes=1),
            )
        )
        db.commit()
    assert guidance(client)["focus_stage_index"] == 0
    assigned, _ = start(client)
    assert assigned["questions"][0]["id"] == question["id"]
    assert assigned["questions"][0]["selection_reason"]["code"] == "due"
    assert len(assigned["questions"]) > 1
    assert all(bank[item["id"]]["stage_index"] == 0 for item in assigned["questions"][1:])


def test_higher_stage_evidence_does_not_hide_earlier_gaps_and_short_sets_never_qualify(client):
    topic = stage_for(SUBJECT, 1)["lessons"][0]["topic_slug"]
    session, _ = start(client, mode="practice", stage=1, topic=topic)
    complete(client, session)
    result = guidance(client)
    assert result["focus_stage_index"] == 0 and result["stages"][1]["ready_lessons"] == 1
    diagnostic, _ = start(client, mode="diagnostic", stage=0)
    assert complete(client, diagnostic)["progress"] is None
    short, _ = start(client)
    assert complete(client, short)["progress"] is None
    result = guidance(client)
    assert result["focus_stage_index"] == 0 and result["stages"][0]["ready_lessons"] == 0


@pytest.mark.parametrize(
    "scenario,ready,status",
    [
        ("legacy", 1, None),
        ("untracked", 0, "untracked"),
        ("incomplete", 0, "outdated"),
        ("foreign", 0, "practice_needed"),
        ("foreign_rows", 0, "outdated"),
        ("study", 0, "practice_needed"),
    ],
)
def test_guidance_uses_compatible_owned_full_practice_not_legacy_flags_or_other_modes(
    client, scenario, ready, status
):
    client.get("/api/stats")
    with SessionLocal() as db:
        db.add(User(id=2, name="Other learner"))
        db.flush()
        topic = stage_for(SUBJECT, 0)["lessons"][0]["topic_slug"]
        db.add(
            RoadmapTopicProgress(
                user_id=1,
                roadmap_slug=SUBJECT,
                topic_slug=topic,
                status="completed",
                quiz_score=100,
                independent_score=100,
                mastery_version=1,
            )
        )
        seed_set(
            db,
            legacy=scenario == "legacy",
            tracked=scenario != "untracked",
            rows=7 if scenario == "incomplete" else 8,
            owner=2 if scenario == "foreign" else 1,
            row_owner=2 if scenario == "foreign_rows" else None,
            mode="study" if scenario == "study" else "practice",
        )
        db.commit()
    result = guidance(client)
    assert result["stages"][0]["ready_lessons"] == ready
    assert result["focus_stage_index"] == 0
    gap = next(
        (lesson for lesson in result["stages"][0]["lessons"] if lesson["topic_slug"] == topic), None
    )
    if status:
        assert gap["status"] == status
    else:
        assert gap is None


def test_all_current_authored_stages_can_be_complete_without_claiming_no_review_remains(client):
    for stage in stages_for(SUBJECT):
        qualify_stage(client, stage["stage_index"])
    result = guidance(client)
    assert result["focus_stage_index"] is None
    assert all(stage["ready_lessons"] == 6 and not stage["lessons"] for stage in result["stages"])
    assert (
        plan(client)["recommendation"] is not None
    )  # Unseen alternate forms remain legitimate practice.


def test_third_stage_is_the_next_full_practice_gap_after_both_earlier_stages(client):
    qualify_stage(client, 0)
    qualify_stage(client, 1)
    result = guidance(client)
    assert result["focus_stage_index"] == 2
    previous = [stage for stage in result["stages"] if stage["stage_index"] < 2]
    assert all(stage["ready_lessons"] == 6 and not stage["lessons"] for stage in previous)
    third = next(stage for stage in result["stages"] if stage["stage_index"] == 2)
    assert third["ready_lessons"] == 0
    assert {lesson["topic_slug"] for lesson in third["lessons"]} == {
        lesson["topic_slug"] for lesson in stage_for(SUBJECT, 2)["lessons"]
    }


def test_guidance_outage_fails_honestly_but_frozen_assignment_answers_budget_and_uuid_replay_survive(
    client, monkeypatch
):
    session, payload = start(client, request_id=str(uuid4()))
    draft = {
        "answers": [{"question_id": session["questions"][0]["id"], "answer": "1/"}],
        "revision": 0,
        "time_spent_seconds": 0,
    }
    assert (
        client.put(f"/api/roadmaps/assessments/{session['id']}/draft", json=draft).status_code
        == 200
    )
    frozen = client.get(f"/api/roadmaps/assessments/{session['id']}").json()
    with SessionLocal() as db:
        snapshot = copy.deepcopy(db.get(RoadmapAssessmentSession, session["id"]).question_snapshot)

    def unavailable(*args, **kwargs):
        raise HTTPException(503, "Current full-practice evidence is unavailable.")

    monkeypatch.setattr(study, "readiness_for_stage", unavailable)
    response = client.get(f"/api/roadmaps/study-plan?roadmap_slug={SUBJECT}")
    assert response.status_code == 503 and "unavailable" in response.json()["detail"]
    replay = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload)
    assert replay.status_code == 200 and replay.json() == frozen
    assert client.get(f"/api/roadmaps/assessments/{session['id']}").json() == frozen
    assert (
        client.post(
            f"/api/roadmaps/{SUBJECT}/assessments", json={**payload, "request_id": str(uuid4())}
        ).status_code
        == 503
    )
    with SessionLocal() as db:
        assert db.get(RoadmapAssessmentSession, session["id"]).question_snapshot == snapshot
        assert db.scalar(select(func.count()).select_from(RoadmapAssessmentSession)) == 1
