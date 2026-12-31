"""Real three-stage probability publication, distinct mastery and frozen recovery."""

import copy
import itertools
import json
import shutil
from collections import Counter
from pathlib import Path
from uuid import uuid4

import pytest

from app.services import curriculum as publication

SUBJECT = "probability"
ROOT = Path(__file__).resolve().parents[1] / "app" / "roadmaps"
STAGE = json.loads((ROOT / "stages" / "probability-stage-3.json").read_text(encoding="utf-8"))
PROOFS = [q for lesson in STAGE["lessons"] for q in lesson["questions"] if q["kind"] == "proof"]


def test_original_third_stage_has_varied_answers_and_no_broken_math_escape_characters():
    catalog = json.loads((ROOT / "catalog.json").read_text(encoding="utf-8"))["roadmaps"]
    assert STAGE["stage_index"] == 2
    assert [lesson["topic_slug"] for lesson in STAGE["lessons"]] == catalog[SUBJECT][12:18]
    questions = [q for lesson in STAGE["lessons"] for q in lesson["questions"]]
    assert Counter(q["kind"] for q in questions) == {
        "number": 40,
        "vector": 5,
        "choice": 10,
        "proof": 5,
    }
    positions = Counter(q["choices"].index(q["answer"]) for q in questions if q["kind"] == "choice")
    assert set(positions) == {0, 1, 2, 3}
    assert max(positions.values()) - min(positions.values()) <= 1

    def inspect(value):
        if isinstance(value, str):
            assert not any(ord(character) < 32 for character in value), repr(value)
        elif isinstance(value, list):
            for child in value:
                inspect(child)
        elif isinstance(value, dict):
            for child in value.values():
                inspect(child)

    inspect(STAGE)


@pytest.mark.parametrize("question", PROOFS, ids=[q["id"] for q in PROOFS])
def test_every_new_proof_accepts_all_and_only_its_valid_dependency_orders(question):
    total = len(question["choices"])
    accepted = []
    for permutation in itertools.permutations(range(1, total + 1)):
        positions = {step: index for index, step in enumerate(permutation)}
        valid = all(
            positions[before] < positions[after] for before, after in question["proof_dependencies"]
        )
        assert publication.grade(question, list(permutation)) == (valid, None)
        if valid:
            accepted.append(permutation)
    assert tuple(question["answer"]) in accepted
    assert tuple(range(1, total + 1)) not in accepted
    if question["id"] in {
        "expectation-and-tail-sum-formulas-08",
        "indicators-and-linearity-of-expectation-08",
        "probability-generating-functions-08",
    }:
        assert len(accepted) > 1


def start(client, stage_index, topic, **extra):
    result = client.post(
        f"/api/roadmaps/{SUBJECT}/assessments",
        json={"mode": "practice", "stage_index": stage_index, "topic_slug": topic, **extra},
    )
    assert result.status_code == 201, result.text
    return result.json()


def responses(session, bank):
    return [
        {"question_id": q["id"], "answer": bank[q["id"]]["answer"]} for q in session["questions"]
    ]


def test_new_third_stage_does_not_replace_a_middle_stage_draft_or_unlock_earlier_exams(client):
    stages = publication.stages_for(SUBJECT)
    assert [stage["stage_index"] for stage in stages] == [0, 1, 2]
    middle = start(client, 1, stages[1]["lessons"][0]["topic_slug"])
    raw = {
        "revision": 1,
        "answers": [{"question_id": middle["questions"][0]["id"], "answer": "[1/"}],
    }
    saved = client.put(f"/api/roadmaps/assessments/{middle['id']}/draft", json=raw)
    assert saved.status_code == 200, saved.text
    bank = publication.questions_for(SUBJECT)
    for lesson in stages[2]["lessons"]:
        current = start(client, 2, lesson["topic_slug"])
        assert current["stage_index"] == 2 and current["scope"] == "stage"
        assert all(bank[q["id"]]["stage_index"] == 2 for q in current["questions"])
        result = client.post(
            f"/api/roadmaps/assessments/{current['id']}/submit",
            json={"answers": responses(current, bank)},
        )
        assert result.status_code == 200, result.text
        assert result.json()["independent_score"] == 100
    for index, expected in [(0, 0), (1, 0), (2, 6)]:
        readiness = client.get(f"/api/roadmaps/{SUBJECT}/exam-readiness?stage_index={index}")
        assert readiness.status_code == 200
        assert readiness.json()["ready_lessons"] == expected
    denied = client.post(
        f"/api/roadmaps/{SUBJECT}/assessments", json={"mode": "exam", "stage_index": 1}
    )
    assert denied.status_code == 409
    recovered = client.get(f"/api/roadmaps/assessments/{middle['id']}")
    assert recovered.status_code == 200
    value = recovered.json()
    assert value["state"] == "active" and value["stage_index"] == 1
    assert value["questions"] == middle["questions"]
    assert value["expires_at"] == middle["expires_at"]
    assert value["draft"]["answers"] == raw["answers"]


@pytest.mark.parametrize("mode", ["practice", "diagnostic"])
def test_actual_third_stage_frozen_work_survives_invalid_replacement_publication(
    client, tmp_path, monkeypatch, mode
):
    token = str(uuid4())
    payload = {"mode": mode, "stage_index": 2, "request_id": token}
    if mode == "practice":
        payload["topic_slug"] = STAGE["lessons"][0]["topic_slug"]
    initial = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload)
    assert initial.status_code == 201, initial.text
    session = initial.json()
    answers = responses(session, publication.questions_for(SUBJECT))
    raw = {
        "revision": 1,
        "answers": [{"question_id": session["questions"][0]["id"], "answer": "1/("}],
    }
    assert (
        client.put(f"/api/roadmaps/assessments/{session['id']}/draft", json=raw).status_code == 200
    )
    assert all(
        not {"answer", "solution", "proof_dependencies", "proof_rationales"}.intersection(q)
        for q in session["questions"]
    )
    copied_stages = tmp_path / "private-stages"
    shutil.copytree(publication.STAGES_ROOT, copied_stages)
    (copied_stages / "probability-stage-3.json").write_text("{bad PRIVATE_STAGE3", encoding="utf-8")
    with monkeypatch.context() as patch:
        patch.setattr(publication, "STAGES_ROOT", copied_stages)
        publication.curriculum.cache_clear()
        try:
            failed = client.get("/api/roadmaps/curriculum")
            assert failed.status_code == 503 and "PRIVATE_STAGE3" not in failed.text
            fresh = client.post(
                f"/api/roadmaps/{SUBJECT}/assessments",
                json={**payload, "request_id": str(uuid4())},
            )
            assert fresh.status_code == 503
            replay = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload)
            assert replay.status_code == 200
            assert replay.json()["questions"] == session["questions"]
            assert replay.json()["draft"]["answers"] == raw["answers"]
            result = client.post(
                f"/api/roadmaps/assessments/{session['id']}/submit", json={"answers": answers}
            )
            assert result.status_code == 200, result.text
            assert result.json()["score"] == 100
            if mode == "diagnostic":
                assert result.json()["progress"] is None
                assert all(
                    topic["study_url"] is None
                    for topic in result.json()["diagnostic_summary"]["topics"]
                )
            saved_feedback = copy.deepcopy(result.json()["feedback"])
            history = client.get(f"/api/roadmaps/assessments/{session['id']}")
            assert history.status_code == 200
            assert history.json()["result"]["feedback"] == saved_feedback
        finally:
            publication.curriculum.cache_clear()
    publication.curriculum.cache_clear()
