"""Actual third-stage teaching, exact entry, proof branching and frozen recovery."""

import copy
import itertools
import json
import shutil
from uuid import uuid4

import pytest

from app.services import curriculum as service

SLUG = "linear-algebra"
INDEX = 2


def stage_questions():
    return [
        question
        for lesson in service.stage_for(SLUG, INDEX)["lessons"]
        for question in lesson["questions"]
    ]


def start(client, topic, **values):
    return client.post(
        f"/api/roadmaps/{SLUG}/assessments",
        json={"mode": "practice", "stage_index": INDEX, "topic_slug": topic, **values},
    )


def answers(session, bank):
    return [
        {"question_id": question["id"], "answer": bank[question["id"]]["answer"]}
        for question in session["questions"]
    ]


def test_real_third_stage_is_canonical_complete_and_public_teaching_excludes_private_helpers():
    stage = service.stage_for(SLUG, INDEX)
    catalog = json.loads(service.CATALOG_PATH.read_text(encoding="utf-8"))["roadmaps"][SLUG]
    assert [lesson["topic_slug"] for lesson in stage["lessons"]] == catalog[12:18]
    assert len(stage_questions()) == 60
    assert sum(question["exam"] for question in stage_questions()) == 12
    assert sum(question["kind"] == "proof" for question in stage_questions()) == 6
    for lesson in stage["lessons"]:
        private = copy.deepcopy(lesson)
        private["private_teacher_key"] = "DO_NOT_PUBLISH_THIS"
        private["worked_examples"][0]["private_teacher_key"] = "DO_NOT_PUBLISH_THIS"
        public = service.public_lesson(SLUG, private)
        assert public["stage_index"] == INDEX
        assert public["practice_count"] == public["practice_form_count"] == 8
        assert public["alternate_form_count"] == 0 and public["question_count"] == 10
        assert "DO_NOT_PUBLISH_THIS" not in json.dumps(public)
        assert "questions" not in public
        for question in lesson["questions"]:
            assert service.grade(question, question["answer"]) == (True, None)
            marked = {**question, "private_teacher_key": "DO_NOT_PUBLISH_THIS"}
            projection = service.public_question(marked)
            assert not {
                "answer",
                "solution",
                "proof_dependencies",
                "proof_rationales",
                "private_teacher_key",
                "exam",
            }.intersection(projection)
            assert projection["hints"] == []


def test_exact_fraction_and_normalization_contracts_accept_the_stated_answer_conventions():
    bank = service.questions_for(SLUG)
    values = {
        "vector-space-axioms-09": ["1/4", "1/16"],
        "bases-and-dimension-01": ["9/2", "-1/2"],
        "column-row-null-and-left-null-spaces-04": [-2, 3, 1],
        "column-row-null-and-left-null-spaces-06": [-2, 1, 1],
        "column-row-null-and-left-null-spaces-07": [[1, 0, -7], [0, 1, 3]],
        "direct-sums-and-quotient-spaces-07": [0, -5, 4],
    }
    for qid, value in values.items():
        assert service.grade(bank[qid], value) == (True, None), qid
    assert service.grade(bank["column-row-null-and-left-null-spaces-04"], [-4, 6, 2]) == (
        False,
        None,
    )
    assert service.grade(bank["bases-and-dimension-01"], ["-1/2", "9/2"]) == (False, None)
    assert service.grade(bank["direct-sums-and-quotient-spaces-07"], [3, -2, 4]) == (False, None)


@pytest.mark.parametrize(
    "question",
    [question for question in stage_questions() if question["kind"] == "proof"],
    ids=lambda question: question["id"],
)
def test_every_semantic_topological_order_is_accepted_but_ascending_display_and_violations_fail(
    question,
):
    total = len(question["choices"])
    valid = 0
    invalid = 0
    for order in itertools.permutations(range(1, total + 1)):
        expected = all(
            order.index(before) < order.index(after)
            for before, after in question["proof_dependencies"]
        )
        actual, error = service.grade(question, list(order))
        assert error is None
        assert actual is expected
        valid += expected
        invalid += not expected
    assert valid >= 2 and invalid > valid
    assert service.grade(question, list(range(1, total + 1))) == (False, None)


def test_third_stage_full_practice_does_not_unlock_either_earlier_exam(client):
    bank = service.questions_for(SLUG)
    topic = service.stage_for(SLUG, INDEX)["lessons"][0]["topic_slug"]
    response = start(client, topic)
    assert response.status_code == 201, response.text
    session = response.json()
    assert session["scope"] == "stage" and session["stage_index"] == INDEX
    assert len(session["questions"]) == 8
    assert all(bank[question["id"]]["stage_index"] == INDEX for question in session["questions"])
    submitted = client.post(
        f"/api/roadmaps/assessments/{session['id']}/submit",
        json={"answers": answers(session, bank)},
    )
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["independent_score"] == 100
    for index, count in ((0, 0), (1, 0), (INDEX, 1)):
        readiness = client.get(f"/api/roadmaps/{SLUG}/exam-readiness?stage_index={index}")
        assert readiness.status_code == 200 and readiness.json()["ready_lessons"] == count
        denied = client.post(
            f"/api/roadmaps/{SLUG}/assessments", json={"mode": "exam", "stage_index": index}
        )
        assert denied.status_code == 409


def test_frozen_third_stage_assignment_raw_entry_and_grading_survive_withdrawn_teaching(
    client, monkeypatch, tmp_path
):
    bank = service.questions_for(SLUG)
    topic = service.stage_for(SLUG, INDEX)["lessons"][0]["topic_slug"]
    token = str(uuid4())
    response = start(client, topic, request_id=token)
    assert response.status_code == 201, response.text
    frozen = response.json()
    qid = next(question["id"] for question in frozen["questions"] if question["kind"] == "vector")
    raw = {"answers": [{"question_id": qid, "answer": "[1/"}], "revision": 3}
    assert (
        client.put(f"/api/roadmaps/assessments/{frozen['id']}/draft", json=raw).status_code == 200
    )
    withdrawn = tmp_path / "withdrawn-stage-publication"
    withdrawn.mkdir()
    for source in service.STAGES_ROOT.glob("*.json"):
        if source.name != "linear-algebra-stage-3.json":
            shutil.copy2(source, withdrawn / source.name)
    monkeypatch.setattr(service, "STAGES_ROOT", withdrawn)
    service.curriculum.cache_clear()
    try:
        assert start(client, topic, request_id=str(uuid4())).status_code == 404
        recovered = client.get(f"/api/roadmaps/assessments/{frozen['id']}")
        assert recovered.status_code == 200
        assert recovered.json()["questions"] == frozen["questions"]
        assert recovered.json()["draft"]["answers"] == raw["answers"]
        assert all(
            "answer" not in question and "solution" not in question
            for question in recovered.json()["questions"]
        )
        replay = start(client, topic, request_id=token)
        assert replay.status_code == 200 and replay.json()["id"] == frozen["id"]
        result = client.post(
            f"/api/roadmaps/assessments/{frozen['id']}/submit",
            json={"answers": answers(frozen, bank)},
        )
        assert result.status_code == 200 and result.json()["score"] == 100, result.text
        assert (
            client.get(f"/api/roadmaps/assessments/{frozen['id']}").json()["result"]
            == result.json()
        )
    finally:
        service.curriculum.cache_clear()
