"""Unknown private fields cannot become public through fresh or frozen assignments."""

import copy
import json

import pytest

from app.db.base import RoadmapAssessmentSession
from app.db.session import SessionLocal
from app.services.curriculum import curriculum, public_presentation, public_question, questions_for

SUBJECTS = sorted(curriculum())
ALLOWED = {
    "id",
    "family_id",
    "kind",
    "prompt",
    "choices",
    "concept",
    "difficulty",
    "topic_slug",
    "lesson_title",
    "math_input_version",
    "answer_format",
    "numeric_tolerance",
    "hint_count",
    "hints",
}


@pytest.mark.parametrize("slug", SUBJECTS)
def test_every_current_original_and_alternate_form_projects_only_explicit_public_fields(slug):
    bank = questions_for(slug)
    assert sum(question["stage_index"] == 0 for question in bank.values()) == 84
    for definition in bank.values():
        internal = {
            **copy.deepcopy(definition),
            "future_grading_notes": {"key": "NEW_PRIVATE_FIELD"},
            "rubric": "NEW_PRIVATE_FIELD",
            "grading": {"answer": "NEW_PRIVATE_FIELD"},
            "hint_count": 999,
            "answer_format": "NEW_PRIVATE_FIELD",
            "numeric_tolerance": {"absolute": 99, "private": "NEW_PRIVATE_FIELD"},
        }
        result = public_question(internal)
        assert not set(result) - ALLOWED
        assert "NEW_PRIVATE_FIELD" not in json.dumps(result)
        assert result["id"] == definition["id"] and result["prompt"] == definition["prompt"]
        assert result["hint_count"] == len(definition["hints"]) and result["hints"] == []
        assert result["family_id"] == definition["family_id"]
        if definition["kind"] == "choice":
            assert sorted(result["choices"]) == sorted(definition["choices"])
        elif "choices" in definition:
            assert result["choices"] == definition["choices"]
        if definition["kind"] in {"number", "vector", "matrix"}:
            assert set(result["numeric_tolerance"]) == {"absolute", "relative"}
            assert result["numeric_tolerance"]["absolute"] <= 0.001


def test_hints_follow_reveal_policy_instead_of_copying_private_presentation_fields():
    question = {
        "id": "policy",
        "kind": "number",
        "answer": 4,
        "hints": ["First hint", "Second hint"],
        "hint_count": 50,
        "private_future": "HIDDEN",
        "answer_format": "incorrect",
    }
    assert public_question(question)["hints"] == []
    assert public_question(question, revealed_hints=1)["hints"] == ["First hint"]
    assert public_question(question, revealed_hints=999)["hints"] == question["hints"]
    hidden = public_question(question, include_hints=False, revealed_hints=999)
    assert hidden["hints"] == [] and hidden["hint_count"] == 0
    assert hidden["answer_format"] == "integer"
    assert "HIDDEN" not in json.dumps(hidden)


def test_historical_projection_is_detached_and_preserves_choice_order():
    stored = {
        "id": "frozen",
        "kind": "choice",
        "choices": ["third", "first", "second"],
        "future_private": "SECRET",
        "answer": "SECRET",
        "hints": ["SECRET"],
        "numeric_tolerance": {"absolute": 0.001, "relative": 0.001, "private": "SECRET"},
    }
    projected = public_presentation(stored)
    assert projected["choices"] == stored["choices"]
    assert "SECRET" not in json.dumps(projected)
    projected["choices"].append("New client value")
    projected["numeric_tolerance"]["absolute"] = 2
    assert len(stored["choices"]) == 3
    assert stored["numeric_tolerance"]["absolute"] == 0.001


@pytest.mark.parametrize("slug", SUBJECTS)
def test_frozen_legacy_presentations_are_filtered_on_resume_without_changing_assignment_or_grading(
    client, slug
):
    topic = curriculum()[slug]["lessons"][0]["topic_slug"]
    started = client.post(
        f"/api/roadmaps/{slug}/assessments", json={"mode": "practice", "topic_slug": topic}
    )
    assert started.status_code == 201
    session = started.json()
    with SessionLocal() as db:
        row = db.get(RoadmapAssessmentSession, session["id"])
        snapshot = copy.deepcopy(row.question_snapshot)
        for entry in snapshot["questions"]:
            entry["presentation"].update(
                future_private="FROZEN_PRIVATE",
                answer="FROZEN_PRIVATE",
                hints=["UNREVEALED_PRIVATE"],
                hint_count=999,
            )
            if "numeric_tolerance" in entry["presentation"]:
                entry["presentation"]["numeric_tolerance"]["private"] = "FROZEN_PRIVATE"
        row.question_snapshot = snapshot
        db.commit()
    resumed = client.get(f"/api/roadmaps/assessments/{session['id']}")
    assert resumed.status_code == 200
    assert resumed.json()["questions"] == session["questions"]
    assert "FROZEN_PRIVATE" not in resumed.text and "UNREVEALED_PRIVATE" not in resumed.text
    bank = questions_for(slug)
    graded = client.post(
        f"/api/roadmaps/assessments/{session['id']}/submit",
        json={
            "answers": [
                {"question_id": question["id"], "answer": bank[question["id"]]["answer"]}
                for question in session["questions"]
            ],
        },
    )
    assert graded.status_code == 200 and graded.json()["score"] == 100
    assert graded.json()["feedback"] and all(
        "expected_answer" in row for row in graded.json()["feedback"]
    )
