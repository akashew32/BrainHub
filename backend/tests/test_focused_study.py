"""Strict topic focus, owned evidence and publication-independent frozen scope."""

from copy import deepcopy
from datetime import datetime, timedelta
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import func, select

from app.api import data as data_api
from app.api import learning, learning_dashboard
from app.api import study as study_api
from app.db.base import (
    RoadmapAssessmentSession,
    RoadmapQuestionAttempt,
    RoadmapTopicProgress,
    StudyPreferences,
    User,
)
from app.db.session import SessionLocal
from app.services import study, study_focus
from app.services.assessment_sessions import freeze_questions
from app.services.curriculum import curriculum, questions_for, stage_for
from app.services.roadmaps import ROADMAP_TOPICS

NOW = datetime(2026, 12, 14, 12)
SUBJECT = "calculus"


@pytest.fixture(autouse=True)
def clock(monkeypatch):
    for module in (learning, learning_dashboard, study_api, data_api):
        monkeypatch.setattr(module, "utc_now", lambda: NOW)


def topics():
    return [stage_for(SUBJECT, index)["lessons"][0]["topic_slug"] for index in range(3)]


def body(focus=None, **extra):
    return {
        "mode": "study",
        "stage_index": 0,
        "budget_minutes": 60,
        "study_topics": topics() if focus is None else focus,
        **extra,
    }


def start(client, focus=None, **extra):
    return client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=body(focus, **extra))


def preview(client, focus=None, **extra):
    params = [("roadmap_slug", SUBJECT), ("budget_minutes", "60")]
    params.extend(("topic", slug) for slug in (topics() if focus is None else focus))
    params.extend(extra.items())
    return client.get("/api/roadmaps/study-plan", params=params)


def counts():
    with SessionLocal() as db:
        return tuple(
            db.scalar(select(func.count()).select_from(model))
            for model in (
                RoadmapAssessmentSession,
                RoadmapQuestionAttempt,
                RoadmapTopicProgress,
                StudyPreferences,
            )
        )


def seed(
    db, question, *, owner=1, attempt_owner=None, correct=False, at=None, stale=False, hints=0
):
    at = at or NOW - timedelta(days=5)
    q = deepcopy(question)
    if stale:
        q["prompt"] += " old semantics"
    answer = q["answer"] if correct else "deliberately wrong"
    row = RoadmapAssessmentSession(
        id=str(uuid4()),
        user_id=owner,
        roadmap_slug=SUBJECT,
        topic_slug=q["topic_slug"],
        stage_index=q["stage_index"],
        mode="practice",
        question_ids=[q["id"]],
        question_snapshot=freeze_questions([q], mode="practice"),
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
                    "prompt": q["prompt"],
                    "submitted_answer": answer,
                    "expected_answer": q["answer"],
                    "correct": correct,
                }
            ],
        },
    )
    db.add(row)
    db.flush()
    db.add(
        RoadmapQuestionAttempt(
            user_id=owner if attempt_owner is None else attempt_owner,
            session_id=row.id,
            roadmap_slug=SUBJECT,
            topic_slug=q["topic_slug"],
            question_id=q["id"],
            concept=q["concept"],
            answer=answer,
            correct=correct,
            hints_used=hints,
            created_at=at,
        )
    )


def complete(client, session, bank=None):
    bank = questions_for(SUBJECT) if bank is None else bank
    return client.post(
        f"/api/roadmaps/assessments/{session['id']}/submit",
        json={
            "answers": [
                {"question_id": q["id"], "answer": bank[q["id"]]["answer"]}
                for q in session["questions"]
            ]
        },
    )


def test_three_stage_focus_is_canonical_bounded_private_and_never_grants_mastery(client):
    selected = topics()
    plan = preview(client, list(reversed(selected)))
    assert plan.status_code == 200, plan.text
    expected = {
        "version": 1,
        "roadmap_slug": SUBJECT,
        "topics": [
            {
                "topic_slug": slug,
                "title": stage_for(SUBJECT, index)["lessons"][0]["title"],
                "stage_index": index,
            }
            for index, slug in enumerate(selected)
        ],
    }
    assert plan.headers["cache-control"] == "private, no-store"
    assert plan.json()["focus"] == plan.json()["recommendation"]["focus"] == expected
    assert plan.json()["empty_reason"] is None
    assert [s["slug"] for s in plan.json()["subjects"]] == [SUBJECT]
    assert counts() == (0, 0, 0, 0)
    created = start(client, list(reversed(selected)))
    assert created.status_code == 201, created.text
    session = created.json()
    bank = questions_for(SUBJECT)
    assert session["study_plan"]["focus"] == expected
    assert (
        session["scope"] == "roadmap"
        and session["stage_index"] is None
        and session["topic_slug"] is None
    )
    assert {bank[q["id"]]["stage_index"] for q in session["questions"]} == {0, 1, 2}
    assert {q["topic_slug"] for q in session["questions"]} <= set(selected)
    assert len({q["family_id"] for q in session["questions"]}) == len(session["questions"]) <= 20
    assert all(bank[q["id"]]["exam"] is False for q in session["questions"])
    assert session["study_plan"]["estimated_seconds"] <= 3600
    assert (
        sum(q["selection_reason"]["estimated_seconds"] for q in session["questions"])
        == session["study_plan"]["estimated_seconds"]
    )
    assert all(
        not {"answer", "solution", "exam", "proof_dependencies"} & q.keys()
        for q in session["questions"]
    )
    graded = complete(client, session)
    assert graded.status_code == 200, graded.text
    assert graded.json()["study_summary"]["focus"] == expected and graded.json()["progress"] is None
    assert counts()[2:] == (0, 0)
    for index in range(3):
        ready = client.get(f"/api/roadmaps/{SUBJECT}/exam-readiness?stage_index={index}").json()
        assert ready["ready_lessons"] == 0 and not ready["eligible"]


@pytest.mark.parametrize(
    "bad",
    [
        [],
        [""],
        [" "],
        [" functions-and-modeling"],
        ["UPPER"],
        ["bad_slug"],
        ["bad--slug"],
        ["a/../b"],
        ["a\nb"],
        ["x" * 161],
        [1],
        [True],
        [None],
        [["nested"]],
        {"topic": "a"},
        "a",
        ["a", "a"],
        [f"topic-{i}" for i in range(7)],
    ],
)
def test_structural_focus_errors_are_422_without_allocating_or_saving_preferences(client, bad):
    response = start(client, bad)
    assert response.status_code == 422, response.text
    assert counts() == (0, 0, 0, 0)


@pytest.mark.parametrize("mode", ["practice", "exam", "review", "diagnostic"])
def test_focus_is_study_only_even_when_a_request_id_already_exists(client, mode):
    token = str(uuid4())
    assert start(client, request_id=token).status_code == 201
    response = start(client, mode=mode, request_id=token)
    assert response.status_code == 422
    assert counts()[0] == 1


@pytest.mark.parametrize(
    "change",
    [
        {"topic_slug": "ignored"},
        {"topic_slug": ""},
        {"stage_index": 1},
        {"review_filters": {}},
        {"review_filters": {"stage_index": 0}},
    ],
)
def test_focus_rejects_conflicting_scope_instead_of_ignoring_it(client, change):
    response = start(client, **change)
    assert response.status_code == 422, response.text
    assert counts() == (0, 0, 0, 0)


def test_unknown_cross_subject_and_outline_topics_are_rejected_on_both_paths(client):
    authored = {lesson["topic_slug"] for lesson in curriculum()[SUBJECT]["lessons"]}
    outline = next(iter(ROADMAP_TOPICS[SUBJECT] - authored))
    foreign = stage_for("probability", 1)["lessons"][0]["topic_slug"]
    for slug in ["nonexistent-topic", foreign, outline]:
        assert start(client, [slug]).status_code == 422
        assert preview(client, [slug]).status_code == 422
    assert client.post("/api/roadmaps/unknown/assessments", json=body()).status_code == 422
    for params in [
        [("topic", topics()[0])],
        [("roadmap_slug", SUBJECT), ("topic", "")],
        [("roadmap_slug", SUBJECT), ("topic", topics()[0]), ("topic", topics()[0])],
        [("roadmap_slug", SUBJECT), *(("topic", f"x-{i}") for i in range(7))],
    ]:
        assert client.get("/api/roadmaps/study-plan", params=params).status_code == 422
    assert counts() == (0, 0, 0, 0)


@pytest.mark.parametrize(
    "extra",
    [
        ("stage_index", "1"),
        ("mode", "exam"),
        ("topic_slug", "ignored"),
        ("concept", "ignored"),
        ("roadmap_slug", SUBJECT),
        ("budget_minutes", "10"),
    ],
)
def test_focused_preview_rejects_ignored_scope_or_duplicate_singletons(client, extra):
    params = [("roadmap_slug", SUBJECT), ("budget_minutes", "5"), ("topic", topics()[0]), extra]
    response = client.get("/api/roadmaps/study-plan", params=params)
    assert response.status_code == 422
    assert counts() == (0, 0, 0, 0)


def test_due_weak_unseen_filtering_excludes_foreign_stale_future_and_reserved_history(client):
    client.get("/api/stats")
    selected = topics()[2]
    other = stage_for(SUBJECT, 0)["lessons"][1]["topic_slug"]
    bank = questions_for(SUBJECT)
    chosen = [q for q in bank.values() if q["topic_slug"] == selected and not q["exam"]]
    outside = next(q for q in bank.values() if q["topic_slug"] == other and not q["exam"])
    reserved = next(q for q in bank.values() if q["topic_slug"] == selected and q["exam"])
    with SessionLocal() as db:
        db.add(User(id=2, name="Other"))
        db.flush()
        seed(db, chosen[0])
        seed(db, outside)
        seed(db, reserved)
        seed(db, chosen[1], owner=2)
        seed(db, chosen[2], attempt_owner=2)
        seed(db, chosen[3], stale=True)
        seed(db, chosen[4], at=NOW + timedelta(days=1))
        db.commit()
    plan = preview(client, [selected]).json()
    assert plan["subjects"][0]["due"] == 1 and plan["subjects"][0]["weak"] > 0
    session = start(client, [selected]).json()
    assert session["questions"][0]["id"] == chosen[0]["id"]
    assert session["questions"][0]["selection_reason"]["code"] == "due"
    assert any(q["selection_reason"]["code"] == "weak" for q in session["questions"][1:])
    assert all(
        q["topic_slug"] == selected and not bank[q["id"]]["exam"] for q in session["questions"]
    )
    assert len({q["family_id"] for q in session["questions"]}) == len(session["questions"])


def test_request_identity_is_order_independent_but_never_broadens_or_changes_focus(client):
    token = str(uuid4())
    payload = body(request_id=token)
    session = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload).json()
    matching = client.post(
        f"/api/roadmaps/{SUBJECT}/assessments",
        json={**payload, "study_topics": list(reversed(topics()))},
    )
    assert matching.status_code == 200 and matching.json() == session
    for focus in [None, [topics()[0]], ["retired-but-well-formed-topic"]]:
        changed = client.post(
            f"/api/roadmaps/{SUBJECT}/assessments", json={**payload, "study_topics": focus}
        )
        assert changed.status_code == 409
    assert counts()[0] == 1


@pytest.mark.parametrize("publication", ["removed", "outage"])
def test_focus_questions_raw_drafts_budget_and_replay_survive_publication_change(
    client, monkeypatch, publication
):
    bank = deepcopy(questions_for(SUBJECT))
    payload = body([topics()[2]], request_id=str(uuid4()))
    created = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload)
    assert created.status_code == 201
    session = created.json()
    qid = session["questions"][0]["id"]
    draft = {"answers": [{"question_id": qid, "answer": ["1/(", "-"]}], "revision": 2}
    assert (
        client.put(f"/api/roadmaps/assessments/{session['id']}/draft", json=draft).status_code
        == 200
    )

    def unavailable(*args, **kwargs):
        if publication == "outage":
            raise HTTPException(503, "Publication unavailable")
        return {}

    monkeypatch.setattr(learning, "curriculum", unavailable)
    monkeypatch.setattr(learning, "questions_for", unavailable)
    monkeypatch.setattr(study_focus, "curriculum", unavailable)
    monkeypatch.setattr(study, "curriculum", unavailable)
    recovered = client.get(f"/api/roadmaps/assessments/{session['id']}")
    replay = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload)
    assert recovered.status_code == replay.status_code == 200
    assert recovered.json()["questions"] == replay.json()["questions"] == session["questions"]
    assert recovered.json()["study_plan"] == replay.json()["study_plan"] == session["study_plan"]
    assert replay.json()["draft"]["answers"] == draft["answers"]
    assert client.post(
        f"/api/roadmaps/{SUBJECT}/assessments", json={**payload, "request_id": str(uuid4())}
    ).status_code in {422, 503}
    hint = client.post(
        f"/api/roadmaps/assessments/{session['id']}/questions/{qid}/hints", json={"index": 1}
    )
    assert hint.status_code == 200
    result = complete(client, session, bank)
    assert result.status_code == 200, result.text
    assert (
        result.json()["score"] == 100
        and result.json()["study_summary"]["focus"] == session["study_plan"]["focus"]
    )


def test_frozen_scope_history_and_export_ignore_private_extra_fields_and_other_owners(client):
    token = str(uuid4())
    session = start(client, [topics()[1]], request_id=token).json()
    expected = session["study_plan"]["focus"]
    with SessionLocal() as db:
        row = db.get(RoadmapAssessmentSession, session["id"])
        snapshot = deepcopy(row.question_snapshot)
        snapshot["study_plan"]["focus"]["private_answer_key"] = "NEVER_PUBLIC"
        snapshot["study_plan"]["focus"]["topics"][0]["private"] = "NEVER_PUBLIC"
        row.question_snapshot = snapshot
        db.commit()
    recovered = client.get(f"/api/roadmaps/assessments/{session['id']}")
    assert recovered.status_code == 200 and recovered.json()["study_plan"]["focus"] == expected
    history = client.get("/api/roadmaps/assessment-sessions?state=all").json()
    assert history["items"][0]["study_focus"] == expected
    archive = client.get("/api/roadmaps/data/export")
    assert archive.status_code == 200
    saved = next(x for x in archive.json()["data"]["assessments"] if x["id"] == session["id"])
    assert saved["study_focus"] == expected and saved["result"] is None
    assert "question_snapshot" not in archive.text and "NEVER_PUBLIC" not in archive.text
    graded = complete(client, session)
    assert graded.status_code == 200
    archive = client.get("/api/roadmaps/data/export")
    saved = next(x for x in archive.json()["data"]["assessments"] if x["id"] == session["id"])
    assert (
        saved["result"]["study_summary"]["focus"] == expected and "NEVER_PUBLIC" not in archive.text
    )
    with SessionLocal() as db:
        db.add(User(id=2, name="Other"))
        db.flush()
        db.get(RoadmapAssessmentSession, session["id"]).user_id = 2
        db.commit()
    assert client.get(f"/api/roadmaps/assessments/{session['id']}").status_code == 404
    assert not client.get("/api/roadmaps/assessment-sessions?state=all").json()["items"]
    fresh = start(client, [topics()[1]], request_id=token)
    assert fresh.status_code == 201 and fresh.json()["id"] != session["id"]


@pytest.mark.parametrize(
    "mutation", ["lost", "duplicate", "subject", "stage", "title", "definition", "request"]
)
def test_corrupt_focus_fails_recovery_closed_without_breaking_history_or_archive(client, mutation):
    token = str(uuid4())
    session = start(client, [topics()[0]], request_id=token).json()
    with SessionLocal() as db:
        row = db.get(RoadmapAssessmentSession, session["id"])
        snapshot = deepcopy(row.question_snapshot)
        focus = snapshot["study_plan"]["focus"]
        if mutation == "lost":
            snapshot["study_plan"]["focus"] = None
        elif mutation == "duplicate":
            focus["topics"].append(deepcopy(focus["topics"][0]))
        elif mutation == "subject":
            focus["roadmap_slug"] = "probability"
        elif mutation == "stage":
            focus["topics"][0]["stage_index"] = True
        elif mutation == "title":
            focus["topics"][0]["title"] = "bad\nprivate"
        elif mutation == "definition":
            snapshot["questions"][0]["definition"]["topic_slug"] = "other-topic"
        else:
            snapshot["study_plan"]["requested_study_topics"] = [topics()[1]]
        row.question_snapshot = snapshot
        db.commit()
    assert start(client, [topics()[0]], request_id=token).status_code == 409
    assert client.get(f"/api/roadmaps/assessments/{session['id']}").status_code == 409
    history = client.get("/api/roadmaps/assessment-sessions?state=all")
    assert history.status_code == 200
    assert history.json()["items"][0]["study_focus_unavailable"] is True
    assert history.json()["items"][0]["open_url"] is None
    archive = client.get("/api/roadmaps/data/export")
    assert archive.status_code == 200
    saved = archive.json()["data"]["assessments"][0]
    assert saved["study_focus_unavailable"] is True and "study_focus" not in saved


def test_exhausted_focus_preview_is_honest_and_never_falls_back_to_other_topics(client):
    client.get("/api/stats")
    selected = topics()[2]
    bank = questions_for(SUBJECT)
    with SessionLocal() as db:
        for q in bank.values():
            if q["topic_slug"] == selected and not q["exam"]:
                seed(db, q, correct=True, at=NOW - timedelta(minutes=1))
        db.commit()
    before = counts()
    response = preview(client, [selected])
    assert response.status_code == 200
    plan = response.json()
    assert plan["recommendation"] is None and plan["empty_reason"]
    assert plan["focus"]["topics"][0]["topic_slug"] == selected
    assert all(plan["subjects"][0][key] == 0 for key in ["due", "weak", "unseen"])
    assert start(client, [selected]).status_code == 409 and counts() == before


def test_six_topic_limit_is_inclusive_without_promising_every_topic_fits_one_budget(client):
    six = [lesson["topic_slug"] for lesson in stage_for(SUBJECT, 1)["lessons"]]
    planned = preview(client, list(reversed(six)))
    assert planned.status_code == 200
    assert [item["topic_slug"] for item in planned.json()["focus"]["topics"]] == six
    assert planned.json()["subjects"][0]["unseen"] == 48
    created = start(client, six, budget_minutes=5)
    assert created.status_code == 201
    assert len(created.json()["study_plan"]["focus"]["topics"]) == 6
    assert {q["topic_slug"] for q in created.json()["questions"]} <= set(six)
    assert created.json()["study_plan"]["estimated_seconds"] <= 300


def test_focused_budget_reasons_and_titles_survive_preferences_and_current_title_changes(
    client, monkeypatch
):
    preferences = {
        "goal_minutes": 20,
        "session_minutes": 5,
        "preferred_roadmap_slug": None,
        "revision": 0,
    }
    assert client.put("/api/roadmaps/study-preferences", json=preferences).status_code == 200
    token = str(uuid4())
    payload = body([topics()[2]], request_id=token, budget_minutes=None)
    session = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload).json()
    assert session["study_plan"]["budget_minutes"] == 5
    assert (
        client.put(
            "/api/roadmaps/study-preferences",
            json={**preferences, "session_minutes": 60, "revision": 1},
        ).status_code
        == 200
    )
    changed = deepcopy(curriculum())
    target = next(
        lesson for lesson in changed[SUBJECT]["lessons"] if lesson["topic_slug"] == topics()[2]
    )
    target["title"] += " revised title"
    monkeypatch.setattr(study_focus, "curriculum", lambda: changed)
    new_preview = preview(client, [topics()[2]])
    assert new_preview.status_code == 200
    assert (
        new_preview.json()["focus"]["topics"][0]["title"]
        != session["study_plan"]["focus"]["topics"][0]["title"]
    )
    replay = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload)
    assert replay.status_code == 200
    assert replay.json()["study_plan"] == session["study_plan"]
    assert replay.json()["questions"] == session["questions"]


def test_legacy_roadmap_wide_study_and_stage_scoped_modes_keep_their_contracts(client):
    token = str(uuid4())
    payload = {
        "mode": "study",
        "budget_minutes": 5,
        "request_id": token,
        "topic_slug": "legacy-ignored",
    }
    response = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload)
    assert response.status_code == 201
    session = response.json()
    assert session["study_plan"]["focus"] is None
    with SessionLocal() as db:
        row = db.get(RoadmapAssessmentSession, session["id"])
        snapshot = deepcopy(row.question_snapshot)
        snapshot["study_plan"].pop("focus")
        snapshot["study_plan"].pop("requested_study_topics")
        row.question_snapshot = snapshot
        db.commit()
    assert client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload).status_code == 200
    assert start(client, [topics()[0]], request_id=token, budget_minutes=5).status_code == 409
    for mode in ["practice", "diagnostic"]:
        options = {"mode": mode, "stage_index": 1}
        if mode == "practice":
            options["topic_slug"] = topics()[1]
        fresh = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=options)
        assert (
            fresh.status_code == 201
            and fresh.json()["stage_index"] == 1
            and fresh.json()["scope"] == "stage"
        )
