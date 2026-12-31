"""Third-stage calculus publication, exact input and frozen-assignment regressions."""

import copy
import json
import shutil
from collections import Counter
from itertools import permutations
from uuid import uuid4

import pytest

from app.services import curriculum as source

SLUG = "calculus"
INDEX = 2


def third():
    return source.stage_for(SLUG, INDEX)


def questions():
    return [question for lesson in third()["lessons"] for question in lesson["questions"]]


def start(client, topic, *, stage=INDEX, request_id=None):
    payload = {"mode": "practice", "stage_index": stage, "topic_slug": topic}
    if request_id:
        payload["request_id"] = request_id
    return client.post(f"/api/roadmaps/{SLUG}/assessments", json=payload)


def submit(client, session, bank):
    return client.post(
        f"/api/roadmaps/assessments/{session['id']}/submit",
        json={
            "answers": [
                {"question_id": row["id"], "answer": bank[row["id"]]["answer"]}
                for row in session["questions"]
            ]
        },
    )


def test_third_stage_is_complete_and_keeps_the_two_earlier_stage_identities():
    stage = third()
    catalog = json.loads(source.CATALOG_PATH.read_text(encoding="utf-8"))["roadmaps"][SLUG]
    assert stage["stage_index"] == INDEX
    assert [lesson["topic_slug"] for lesson in stage["lessons"]] == catalog[12:18]
    assert [row["stage_index"] for row in source.stages_for(SLUG)] == [0, 1, 2]
    assert Counter(question["kind"] for question in questions()) == {
        "number": 33,
        "vector": 12,
        "choice": 10,
        "proof": 5,
    }
    assert sum(question["exam"] for question in questions()) == 12
    for lesson in stage["lessons"]:
        assert len(lesson["sections"]) == 4
        assert len(lesson["worked_examples"]) == 2
        assert len(lesson["questions"]) == 10
        assert sum(not question["exam"] for question in lesson["questions"]) == 8
    prior_paths = [
        (source.ROOT / "calculus.json", 0),
        (source.STAGES_ROOT / "calculus-stage-2.json", 1),
    ]
    for path, index in prior_paths:
        original = json.loads(path.read_text(encoding="utf-8"))
        prior = source.stage_for(SLUG, index)
        for original_lesson, actual_lesson in zip(
            original["lessons"], prior["lessons"], strict=True
        ):
            assert actual_lesson["questions"] == original_lesson["questions"]
    assert not {
        question["id"]
        for lesson in source.stage_for(SLUG, 1)["lessons"]
        for question in lesson["questions"]
    }.intersection(question["id"] for question in questions())


def test_choices_retain_all_four_positions_without_predictable_first_option_keys():
    counts = Counter(
        question["choices"].index(question["answer"])
        for question in questions()
        if question["kind"] == "choice"
    )
    assert set(counts) == {0, 1, 2, 3}
    assert sorted(counts.values()) == [2, 2, 3, 3]


PROOFS = [question for question in questions() if question["kind"] == "proof"]


@pytest.mark.parametrize("question", PROOFS, ids=[question["id"] for question in PROOFS])
def test_every_valid_proof_order_is_accepted_and_every_broken_dependency_rejected(question):
    indices = list(range(1, len(question["choices"]) + 1))
    valid = 0
    for order in permutations(indices):
        expected = all(
            order.index(before) < order.index(after)
            for before, after in question["proof_dependencies"]
        )
        assert source.grade(question, list(order)) == (expected, None)
        valid += expected
    assert valid >= 1
    assert source.grade(question, indices) == (False, None)
    assert set(question["proof_rationales"]) == {str(index) for index in indices}


@pytest.mark.parametrize(
    "suffix,raw",
    [
        ("derivative-from-first-principles-04", "1/6"),
        ("product-quotient-and-chain-rules-04", "-19/16"),
        ("implicit-and-logarithmic-differentiation-09", "-1/5"),
        ("derivatives-of-inverse-and-transcendental-functions-07", "5/4"),
        ("derivatives-of-inverse-and-transcendental-functions-03", "0.6931471805599453"),
        ("higher-derivatives-and-taylor-polynomials-09", "[0,1,-1/2,1/3]"),
        ("automatic-differentiation-intuition-09", "[2/3,4/9]"),
    ],
)
def test_authored_numeric_notation_is_accepted_by_the_actual_bounded_input_contract(suffix, raw):
    bank = source.questions_for(SLUG)
    assert source.grade(bank[suffix], raw) == (True, None)


def test_logarithm_derivative_question_requests_a_supported_decimal_answer():
    question = source.questions_for(SLUG)["derivatives-of-inverse-and-transcendental-functions-03"]
    assert "Give a decimal approximation" in question["prompt"]
    assert source.grade(question, "0.69314718") == (True, None)
    correct, message = source.grade(question, "ln(2)")
    assert correct is False and message


def test_third_stage_qualification_cannot_unlock_either_prior_stage_exam(client):
    bank = source.questions_for(SLUG)
    for lesson in third()["lessons"]:
        for wrong_stage in (0, 1):
            assert start(client, lesson["topic_slug"], stage=wrong_stage).status_code == 404
        created = start(client, lesson["topic_slug"])
        assert created.status_code == 201, created.text
        session = created.json()
        assert session["stage_index"] == INDEX and session["scope"] == "stage"
        assert len(session["questions"]) == 8
        graded = submit(client, session, bank)
        assert graded.status_code == 200, graded.text
        assert graded.json()["independent_score"] == 100
        for earlier in (0, 1):
            response = client.get(f"/api/roadmaps/{SLUG}/exam-readiness?stage_index={earlier}")
            assert response.status_code == 200
            assert response.json()["ready_lessons"] == 0
    readiness = client.get(f"/api/roadmaps/{SLUG}/exam-readiness?stage_index={INDEX}").json()
    assert readiness["eligible"] and readiness["ready_lessons"] == 6
    for earlier in (0, 1):
        denied = client.post(
            f"/api/roadmaps/{SLUG}/assessments",
            json={"mode": "exam", "stage_index": earlier},
        )
        assert denied.status_code == 409
    exam = client.post(
        f"/api/roadmaps/{SLUG}/assessments",
        json={"mode": "exam", "stage_index": INDEX},
    )
    assert exam.status_code == 201
    assert all(bank[row["id"]]["exam"] for row in exam.json()["questions"])


def test_public_third_stage_teaching_and_unsubmitted_questions_keep_private_fields_out(client):
    private = {"answer", "solution", "exam", "proof_dependencies", "proof_rationales"}
    for lesson in third()["lessons"]:
        public = client.get(f"/api/roadmaps/{SLUG}/lessons/{lesson['topic_slug']}")
        assert public.status_code == 200
        data = public.json()
        assert data["stage_index"] == INDEX
        assert data["question_count"] == 10 and data["practice_count"] == 8
        assert data["worked_examples"] == lesson["worked_examples"]
        assert "questions" not in data
        session = start(client, lesson["topic_slug"]).json()
        for question in session["questions"]:
            assert not private.intersection(question)
            assert question["hints"] == []


@pytest.fixture
def copied_publication(tmp_path, monkeypatch):
    destination = tmp_path / "stages"
    shutil.copytree(source.STAGES_ROOT, destination)
    monkeypatch.setattr(source, "STAGES_ROOT", destination)
    source.curriculum.cache_clear()
    yield destination / "calculus-stage-3.json"
    source.curriculum.cache_clear()


@pytest.mark.parametrize("withdrawal", ["removed", "invalid"])
def test_real_third_stage_frozen_assignment_and_partial_vector_survive_publication_failure(
    copied_publication, client, withdrawal
):
    topic = third()["lessons"][0]["topic_slug"]
    bank = copy.deepcopy(source.questions_for(SLUG))
    token = str(uuid4())
    created = start(client, topic, request_id=token)
    assert created.status_code == 201
    session = created.json()
    vector = next(row for row in session["questions"] if row["kind"] == "vector")
    raw = [{"question_id": vector["id"], "answer": "[1/"}]
    saved = client.put(
        f"/api/roadmaps/assessments/{session['id']}/draft",
        json={"revision": 1, "answers": raw},
    )
    assert saved.status_code == 200
    if withdrawal == "removed":
        copied_publication.unlink()
    else:
        copied_publication.write_text("{INVALID_PRIVATE_CALCULUS_BANK", encoding="utf-8")
    source.curriculum.cache_clear()
    assert start(client, topic).status_code == (404 if withdrawal == "removed" else 503)
    replay = start(client, topic, request_id=token)
    assert replay.status_code == 200
    assert replay.json()["id"] == session["id"]
    assert replay.json()["questions"] == session["questions"]
    assert replay.json()["expires_at"] == session["expires_at"]
    assert replay.json()["draft"]["answers"] == raw
    result = submit(client, session, bank)
    assert result.status_code == 200, result.text
    assert result.json()["score"] == 100
    recovered = client.get(f"/api/roadmaps/assessments/{session['id']}")
    assert recovered.status_code == 200
    assert recovered.json()["result"]["feedback"] == result.json()["feedback"]


def test_an_existing_second_stage_assignment_is_unchanged_when_the_third_stage_appears(
    copied_publication, client
):
    content = copied_publication.read_bytes()
    copied_publication.unlink()
    source.curriculum.cache_clear()
    topic = source.stage_for(SLUG, 1)["lessons"][0]["topic_slug"]
    token = str(uuid4())
    bank = copy.deepcopy(source.questions_for(SLUG))
    old = start(client, topic, stage=1, request_id=token)
    assert old.status_code == 201
    session = old.json()
    copied_publication.write_bytes(content)
    source.curriculum.cache_clear()
    replay = start(client, topic, stage=1, request_id=token)
    assert replay.status_code == 200
    assert replay.json()["questions"] == session["questions"]
    assert replay.json()["id"] == session["id"]
    assert replay.json()["expires_at"] == session["expires_at"]
    result = submit(client, session, bank)
    assert result.status_code == 200 and result.json()["independent_score"] == 100
    readiness = client.get(f"/api/roadmaps/{SLUG}/exam-readiness?stage_index={INDEX}")
    assert readiness.status_code == 200 and readiness.json()["ready_lessons"] == 0
