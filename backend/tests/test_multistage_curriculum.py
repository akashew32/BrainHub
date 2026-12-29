"""Real two-stage API allocations, isolation, recovery and private publication checks."""

import copy
import json
import shutil
from datetime import datetime
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import func, select

from app.api import learning
from app.db.base import RoadmapAssessmentSession, RoadmapTopicProgress
from app.db.session import SessionLocal
from app.services import curriculum as curriculum_service
from app.services import question_forms

NOW = datetime(2026, 12, 10, 12)
SUBJECT = "probability"


@pytest.fixture
def published_stage(tmp_path, monkeypatch):
    base = tmp_path / "curriculum"
    additional = tmp_path / "stages"
    base.mkdir()
    additional.mkdir()
    # This fixture publishes synthetic mathematics, so isolate optional forms
    # from actual later-stage releases while keeping the foundation protocol.
    fixture_forms = tmp_path / "fixture-forms"
    fixture_forms.mkdir()
    for form_path in question_forms.FORMS_ROOT.glob("*.json"):
        shutil.copy2(form_path, fixture_forms / form_path.name)
    monkeypatch.setattr(question_forms, "FORMS_ROOT", fixture_forms)
    for path in curriculum_service.ROOT.glob("*.json"):
        shutil.copy2(path, base / path.name)
    data = json.loads((base / f"{SUBJECT}.json").read_text(encoding="utf-8"))
    catalog = json.loads(curriculum_service.CATALOG_PATH.read_text(encoding="utf-8"))["roadmaps"]
    original_topics = [lesson["topic_slug"] for lesson in data["lessons"]]
    data["stage_index"] = 1
    data["sources"] = [
        {"title": "Second-stage fixture source", "url": "https://example.com/stage-two"}
    ]
    topics = catalog[SUBJECT][6:12]
    for lesson, topic in zip(data["lessons"], topics, strict=True):
        lesson["topic_slug"] = topic
        lesson["title"] = topic.replace("-", " ").capitalize()
        for index, question in enumerate(lesson["questions"], start=1):
            question["id"] = f"{topic}-{index:02}"
    path = additional / f"{SUBJECT}-stage-2.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    monkeypatch.setattr(curriculum_service, "ROOT", base)
    monkeypatch.setattr(curriculum_service, "STAGES_ROOT", additional)
    monkeypatch.setattr(learning, "utc_now", lambda: NOW)
    curriculum_service.curriculum.cache_clear()
    yield {
        "path": path,
        "data": data,
        "base": base,
        "topics": topics,
        "original_topics": original_topics,
    }
    curriculum_service.curriculum.cache_clear()


def start(client, *, stage=1, topic=None, mode="practice", **extra):
    payload = {"mode": mode, "stage_index": stage, **extra}
    if topic is not None:
        payload["topic_slug"] = topic
    return client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload)


def answers(session):
    bank = curriculum_service.questions_for(SUBJECT)
    return [
        {"question_id": question["id"], "answer": bank[question["id"]]["answer"]}
        for question in session["questions"]
    ]


def submit(client, session, values=None):
    return client.post(
        f"/api/roadmaps/assessments/{session['id']}/submit",
        json={"answers": answers(session) if values is None else values},
    )


def qualify(client, stage):
    data = curriculum_service.stage_for(SUBJECT, stage)
    for lesson in data["lessons"]:
        response = start(client, stage=stage, topic=lesson["topic_slug"])
        assert response.status_code == 201, response.text
        result = submit(client, response.json())
        assert result.status_code == 200 and result.json()["independent_score"] == 100


def test_published_index_keeps_separate_stages_and_lesson_sources_without_private_fields(
    published_stage, client
):
    subject = curriculum_service.curriculum()[SUBJECT]
    assert len(subject["lessons"]) == 12 and subject["stage_index"] == 0
    assert [stage["stage_index"] for stage in curriculum_service.stages_for(SUBJECT)] == [0, 1]
    index = client.get("/api/roadmaps/curriculum").json()
    stages = [row for row in index["roadmaps"] if row["slug"] == SUBJECT]
    assert [(row["stage_index"], len(row["lessons"])) for row in stages] == [(0, 6), (1, 6)]
    assert stages[1]["lessons"][0]["topic_slug"] == published_stage["topics"][0]
    response = client.get(f"/api/roadmaps/{SUBJECT}/lessons/{published_stage['topics'][0]}")
    assert response.status_code == 200
    lesson = response.json()
    assert lesson["stage_index"] == 1 and lesson["question_count"] == 10
    assert lesson["practice_form_count"] == 8 and lesson["alternate_form_count"] == 0
    assert lesson["sources"] == published_stage["data"]["sources"]
    assert "questions" not in lesson and "answer" not in response.text
    assert curriculum_service.stage_for(SUBJECT, 2) is None


def test_original_and_optional_new_stage_forms_are_validated_separately(
    published_stage, tmp_path, monkeypatch
):
    bank = curriculum_service.questions_for(SUBJECT)
    assert len(bank) == 144
    assert sum(question["stage_index"] == 0 for question in bank.values()) == 84
    assert sum(question["stage_index"] == 1 for question in bank.values()) == 60
    forms_root = tmp_path / "forms"
    forms_root.mkdir()
    (forms_root / "stages").mkdir()
    for path in question_forms.FORMS_ROOT.glob("*.json"):
        shutil.copy2(path, forms_root / path.name)
    forms = json.loads((forms_root / f"{SUBJECT}.json").read_text(encoding="utf-8"))
    mapping = dict(zip(published_stage["original_topics"], published_stage["topics"], strict=True))
    for form in forms["forms"]:
        topic, ordinal = form["family_id"].rsplit("-", 1)
        form["family_id"] = mapping[topic] + "-" + ordinal
        form["id"] = form["family_id"] + "--alt-01"
    extra_path = forms_root / "stages" / f"{SUBJECT}-stage-2.json"
    extra_path.write_text(json.dumps(forms), encoding="utf-8")
    monkeypatch.setattr(question_forms, "FORMS_ROOT", forms_root)
    expanded = curriculum_service.questions_for(SUBJECT)
    assert len(expanded) == 168
    assert sum(question["stage_index"] == 1 for question in expanded.values()) == 84
    forms["forms"][0]["family_id"] = next(
        qid for qid, question in bank.items() if question["stage_index"] == 0
    )
    extra_path.write_text(json.dumps(forms), encoding="utf-8")
    question_forms._read_forms.cache_clear()
    with pytest.raises(HTTPException) as error:
        curriculum_service.questions_for(SUBJECT)
    assert error.value.status_code == 503


@pytest.mark.parametrize(
    "stage, topic_kind, status",
    [
        (0, "later", 404),
        (1, "original", 404),
        (2, "later", 404),
        (True, "later", 422),
        ("1", "later", 422),
    ],
)
def test_mismatched_or_unreleased_stage_cannot_allocate_a_lesson(
    published_stage, client, stage, topic_kind, status
):
    topic = (
        published_stage["topics"][0]
        if topic_kind == "later"
        else published_stage["original_topics"][0]
    )
    response = start(client, stage=stage, topic=topic)
    assert response.status_code == status
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(RoadmapAssessmentSession)) == 0


def test_practice_diagnostic_and_exam_allocations_do_not_cross_stages(published_stage, client):
    second = set(published_stage["topics"])
    practice = start(client, topic=published_stage["topics"][0])
    assert practice.status_code == 201
    session = practice.json()
    assert session["scope"] == "stage" and session["stage_index"] == 1
    assert len(session["questions"]) == 8
    assert {question["topic_slug"] for question in session["questions"]} == {
        published_stage["topics"][0]
    }
    diagnostic = start(client, mode="diagnostic")
    assert diagnostic.status_code == 201
    sample = diagnostic.json()
    assert sample["scope"] == "stage" and sample["stage_index"] == 1
    assert (
        len(sample["questions"]) == 12
        and {question["topic_slug"] for question in sample["questions"]} == second
    )
    assert all(
        question["hints"] == [] and question["hint_count"] == 0 for question in sample["questions"]
    )
    result = submit(client, sample)
    assert result.status_code == 200 and result.json()["progress"] is None
    assert {
        topic["topic_slug"] for topic in result.json()["diagnostic_summary"]["topics"]
    } == second
    readiness = client.get(f"/api/roadmaps/{SUBJECT}/exam-readiness?stage_index=1").json()
    assert readiness["required_lessons"] == 6 and readiness["ready_lessons"] == 0
    assert start(client, mode="exam").status_code == 409
    qualify(client, 0)
    assert client.get(f"/api/roadmaps/{SUBJECT}/exam-readiness").json()["eligible"] is True
    assert (
        client.get(f"/api/roadmaps/{SUBJECT}/exam-readiness?stage_index=1").json()["eligible"]
        is False
    )
    assert start(client, mode="exam").status_code == 409
    qualify(client, 1)
    exam = start(client, mode="exam")
    assert exam.status_code == 201
    assert len(exam.json()["questions"]) == 12
    assert {question["topic_slug"] for question in exam.json()["questions"]} == second
    assert all(question["hints"] == [] for question in exam.json()["questions"])


def test_new_stage_start_replay_recovery_and_grading_survive_later_stage_removal(
    published_stage, client
):
    token = str(uuid4())
    response = start(client, topic=published_stage["topics"][0], request_id=token)
    assert response.status_code == 201
    session = response.json()
    values = answers(session)
    raw = {
        "revision": 1,
        "answers": [{"question_id": session["questions"][0]["id"], "answer": "1/("}],
    }
    assert (
        client.put(f"/api/roadmaps/assessments/{session['id']}/draft", json=raw).status_code == 200
    )
    published_stage["path"].unlink()
    curriculum_service.curriculum.cache_clear()
    replay = start(client, topic=published_stage["topics"][0], request_id=token)
    assert replay.status_code == 200 and replay.json()["id"] == session["id"]
    assert replay.json()["questions"] == session["questions"]
    assert replay.json()["draft"]["answers"] == raw["answers"]
    result = submit(client, session, values)
    assert result.status_code == 200 and result.json()["score"] == 100
    assert client.get(f"/api/roadmaps/{SUBJECT}/exam-readiness?stage_index=1").status_code == 404
    history = client.get("/api/roadmaps/assessment-sessions").json()["items"][0]
    assert history["scope"] == "stage" and history["stage_index"] == 1 and history["open_url"]


def test_existing_foundation_assignment_is_unchanged_when_a_later_stage_is_published(
    published_stage, client
):
    content = published_stage["path"].read_text(encoding="utf-8")
    published_stage["path"].unlink()
    curriculum_service.curriculum.cache_clear()
    token = str(uuid4())
    original = start(client, stage=0, topic=published_stage["original_topics"][0], request_id=token)
    assert original.status_code == 201
    session = original.json()
    values = answers(session)
    published_stage["path"].write_text(content, encoding="utf-8")
    curriculum_service.curriculum.cache_clear()
    replay = start(client, stage=0, topic=published_stage["original_topics"][0], request_id=token)
    assert replay.status_code == 200
    assert replay.json()["questions"] == session["questions"]
    assert replay.json()["expires_at"] == session["expires_at"]
    assert replay.json()["id"] == session["id"]
    assert submit(client, session, values).json()["independent_score"] == 100
    assert client.get(f"/api/roadmaps/{SUBJECT}/exam-readiness").json()["ready_lessons"] == 1
    assert (
        client.get(f"/api/roadmaps/{SUBJECT}/exam-readiness?stage_index=1").json()["ready_lessons"]
        == 0
    )


@pytest.mark.parametrize("mode", ["practice", "diagnostic"])
def test_bad_new_publication_does_not_strand_a_frozen_assignment(published_stage, client, mode):
    token = str(uuid4())
    response = start(
        client,
        mode=mode,
        topic=published_stage["topics"][0] if mode == "practice" else None,
        request_id=token,
    )
    assert response.status_code == 201
    session = response.json()
    values = answers(session)
    published_stage["path"].write_text("{bad PRIVATE_PUBLICATION", encoding="utf-8")
    curriculum_service.curriculum.cache_clear()
    assert client.get("/api/roadmaps/curriculum").status_code == 503
    assert (
        start(
            client, mode=mode, topic=published_stage["topics"][0] if mode == "practice" else None
        ).status_code
        == 503
    )
    replay = start(
        client,
        mode=mode,
        topic=published_stage["topics"][0] if mode == "practice" else None,
        request_id=token,
    )
    assert replay.status_code == 200 and replay.json()["questions"] == session["questions"]
    result = submit(client, session, values)
    assert result.status_code == 200 and result.json()["score"] == 100, result.text
    if mode == "diagnostic":
        assert all(
            topic["study_url"] is None for topic in result.json()["diagnostic_summary"]["topics"]
        )
    else:
        assert result.json()["progress"]["status"] == "completed"
    assert client.get(f"/api/roadmaps/assessments/{session['id']}").status_code == 200
    history = client.get("/api/roadmaps/assessment-sessions")
    assert history.status_code == 200
    saved = history.json()["items"][0]
    assert saved["open_url"] and saved["result_available"] and saved["study_url"] is None


def test_unavailable_publication_preserves_completed_diagnostic_feedback_and_reflections(
    published_stage, client
):
    session = start(client, mode="diagnostic").json()
    values = answers(session)
    bank = curriculum_service.questions_for(SUBJECT)
    missed = next(row for row in values if bank[row["question_id"]]["kind"] == "number")
    missed["answer"] = bank[missed["question_id"]]["answer"] + 1
    result = submit(client, session, values)
    assert result.status_code == 200
    stored_result = copy.deepcopy(result.json())
    assert all(topic["study_url"] for topic in stored_result["diagnostic_summary"]["topics"])
    qid = missed["question_id"]
    note = client.put(
        f"/api/roadmaps/notebook/{SUBJECT}/{qid}/note",
        json={"text": "Keep this diagnostic reflection.", "revision": 0},
    )
    assert note.status_code == 200
    published_stage["path"].write_text("{bad publication", encoding="utf-8")
    curriculum_service.curriculum.cache_clear()
    recovered = client.get(f"/api/roadmaps/assessments/{session['id']}")
    assert recovered.status_code == 200
    assert recovered.json()["result"]["feedback"] == stored_result["feedback"]
    assert all(
        topic["study_url"] is None
        for topic in recovered.json()["result"]["diagnostic_summary"]["topics"]
    )
    notebook = client.get(f"/api/roadmaps/notebook/{SUBJECT}/{qid}")
    assert notebook.status_code == 200
    detail = notebook.json()
    assert "Keep this diagnostic reflection." in json.dumps(detail)
    assert detail["entry"]["practice_url"] is None
    with SessionLocal() as db:
        assert db.get(RoadmapAssessmentSession, session["id"]).result == stored_result


def test_roadmap_wide_review_and_study_include_later_stage_recall_without_false_stage_labels(
    published_stage, client
):
    session = start(client, topic=published_stage["topics"][0]).json()
    values = answers(session)
    bank = curriculum_service.questions_for(SUBJECT)
    missed = next(row for row in values if bank[row["question_id"]]["kind"] == "number")
    missed["answer"] = bank[missed["question_id"]]["answer"] + 1
    assert submit(client, session, values).status_code == 200
    for mode in ("review", "study"):
        assert start(client, stage=1, mode=mode).status_code == 422
        response = start(client, stage=0, mode=mode, request_id=str(uuid4()))
        assert response.status_code == 201, response.text
        created = response.json()
        assert created["scope"] == "roadmap" and created["stage_index"] is None
        assert missed["question_id"] in {question["id"] for question in created["questions"]}
        with SessionLocal() as db:
            assert db.get(RoadmapAssessmentSession, created["id"]).stage_index == 0
        history = client.get("/api/roadmaps/assessment-sessions").json()["items"]
        summary = next(row for row in history if row["id"] == created["id"])
        assert summary["scope"] == "roadmap" and summary["stage_index"] is None
    archive = client.get("/api/roadmaps/data/export")
    assert archive.status_code == 200
    exported = archive.json()["data"]["assessments"]
    assert all(
        row["scope"] == "roadmap" and row["stage_index"] == 0
        for row in exported
        if row["mode"] in {"review", "study"}
    )
    assert all(
        row["scope"] == "stage" and row["stage_index"] == 1
        for row in exported
        if row["mode"] == "practice"
    )
    assert "question_snapshot" not in archive.text
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(RoadmapTopicProgress)) == 1


def test_public_lesson_whitelists_teaching_fields_and_does_not_share_mutable_lists(published_stage):
    lesson = curriculum_service.stage_for(SUBJECT, 1)["lessons"][0]
    private = copy.deepcopy(lesson)
    private["teacher_notes"] = "PRIVATE_TEACHER"
    private["sections"][0]["teacher_notes"] = "PRIVATE_TEACHER"
    private["worked_examples"][0]["teacher_notes"] = "PRIVATE_TEACHER"
    public = curriculum_service.public_lesson(SUBJECT, private)
    assert "PRIVATE_TEACHER" not in json.dumps(public)
    assert public["worked_examples"][0]["result"] == lesson["worked_examples"][0]["result"]
    public["objectives"].append("Client-only value")
    public["sections"][0]["body"] = "Client-only value"
    assert private["objectives"] == lesson["objectives"]
    assert private["sections"][0]["body"] == lesson["sections"][0]["body"]


@pytest.mark.parametrize(
    "mutation",
    [
        "wrong_stage",
        "boolean_stage",
        "wrong_subject",
        "wrong_order",
        "duplicate_id",
        "old_stage_id",
        "incomplete",
        "bad_source",
    ],
)
def test_invalid_published_stage_fails_closed_without_revealing_its_contents(
    published_stage, mutation
):
    data = copy.deepcopy(published_stage["data"])
    if mutation == "wrong_stage":
        data["stage_index"] = 2
    elif mutation == "boolean_stage":
        data["stage_index"] = True
    elif mutation == "wrong_subject":
        data["roadmap_slug"] = "calculus"
    elif mutation == "wrong_order":
        data["lessons"].reverse()
    elif mutation == "duplicate_id":
        data["lessons"][1]["questions"][0]["id"] = data["lessons"][0]["questions"][0]["id"]
    elif mutation == "old_stage_id":
        data["lessons"][0]["questions"][0]["id"] = published_stage["original_topics"][0] + "-01"
    elif mutation == "incomplete":
        data["lessons"].pop()
    else:
        data["sources"] = [{"private": "PRIVATE_TEACHER"}]
    published_stage["path"].write_text(json.dumps(data), encoding="utf-8")
    curriculum_service.curriculum.cache_clear()
    with pytest.raises(HTTPException) as error:
        curriculum_service.curriculum()
    assert error.value.status_code == 503 and "PRIVATE_TEACHER" not in str(error.value)
