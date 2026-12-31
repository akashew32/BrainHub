"""Actual combinatorics publication, scoped identities and finite theorem boundaries."""

import copy
import itertools
import json
import math
import shutil
from collections import Counter
from pathlib import Path
from uuid import uuid4

import pytest

from app.services import curriculum as publication

ROOT = Path(__file__).resolve().parents[1] / "app" / "roadmaps"
STAGE = json.loads((ROOT / "stages" / "discrete-math-stage-3.json").read_text(encoding="utf-8"))
SUBJECT = "discrete-math"
PROOFS = [q for lesson in STAGE["lessons"] for q in lesson["questions"] if q["kind"] == "proof"]


def test_complete_combinatorics_stage_has_exact_models_varied_choices_and_clean_text():
    catalog = json.loads((ROOT / "catalog.json").read_text(encoding="utf-8"))["roadmaps"]
    assert STAGE["stage_index"] == 2
    assert [lesson["topic_slug"] for lesson in STAGE["lessons"]] == catalog[SUBJECT][12:18]
    questions = [q for lesson in STAGE["lessons"] for q in lesson["questions"]]
    assert Counter(q["kind"] for q in questions) == {
        "number": 32,
        "vector": 8,
        "choice": 12,
        "proof": 8,
    }
    assert Counter(q["choices"].index(q["answer"]) for q in questions if q["kind"] == "choice") == {
        0: 3,
        1: 3,
        2: 3,
        3: 3,
    }
    assert max(Counter(tuple(q["answer"]) for q in PROOFS).values()) <= 2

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
def test_all_new_proof_permutations_respect_exactly_the_authored_prerequisites(question):
    total = len(question["choices"])
    valid_orders = []
    for permutation in itertools.permutations(range(1, total + 1)):
        positions = {step: index for index, step in enumerate(permutation)}
        valid = all(positions[a] < positions[b] for a, b in question["proof_dependencies"])
        assert publication.grade(question, list(permutation)) == (valid, None)
        if valid:
            valid_orders.append(permutation)
    assert tuple(question["answer"]) in valid_orders
    assert tuple(range(1, total + 1)) not in valid_orders
    if question["id"] in {
        "sum-product-division-and-bijection-principles-10",
        "inclusion-exclusion-08",
        "double-counting-08",
        "pigeonhole-and-ramsey-style-arguments-08",
        "pigeonhole-and-ramsey-style-arguments-10",
    }:
        assert len(valid_orders) > 1


def test_elementary_six_vertex_triangle_theorem_and_five_cycle_boundary():
    def data(vertices):
        edges = list(itertools.combinations(range(vertices), 2))
        indices = {edge: index for index, edge in enumerate(edges)}
        triangles = [
            (indices[a, b], indices[a, c], indices[b, c])
            for a, b, c in itertools.combinations(range(vertices), 3)
        ]
        return edges, triangles

    def monochromatic(mask, triangle):
        a, b, c = triangle
        return (mask >> a) & 1 == (mask >> b) & 1 == (mask >> c) & 1

    edges, triangles = data(6)
    assert all(
        any(monochromatic(mask, triangle) for triangle in triangles)
        for mask in range(1 << len(edges))
    )
    edges, triangles = data(5)
    red_cycle = {tuple(sorted((vertex, (vertex + 1) % 5))) for vertex in range(5)}
    mask = sum(1 << index for index, edge in enumerate(edges) if edge in red_cycle)
    assert not any(monochromatic(mask, triangle) for triangle in triangles)


def test_balanced_pair_formula_matches_all_small_integer_allocation_boundaries():
    for objects in range(9):
        for boxes in range(1, 5):
            costs = [
                sum(math.comb(load, 2) for load in loads)
                for loads in itertools.product(range(objects + 1), repeat=boxes)
                if sum(loads) == objects
            ]
            quotient, remainder = divmod(objects, boxes)
            balanced = remainder * math.comb(quotient + 1, 2) + (boxes - remainder) * math.comb(
                quotient, 2
            )
            assert min(costs) == balanced


def start(client, subject, stage, topic):
    response = client.post(
        f"/api/roadmaps/{subject}/assessments",
        json={"mode": "practice", "stage_index": stage, "topic_slug": topic},
    )
    assert response.status_code == 201, response.text
    return response.json()


def submit(client, session, bank):
    return client.post(
        f"/api/roadmaps/assessments/{session['id']}/submit",
        json={
            "answers": [
                {"question_id": q["id"], "answer": bank[q["id"]]["answer"]}
                for q in session["questions"]
            ]
        },
    )


def test_same_topic_and_question_ids_do_not_cross_subject_or_stage_ownership(client):
    topic = "stars-and-bars"
    probability = start(client, "probability", 0, topic)
    probability_bank = publication.questions_for("probability")
    first = submit(client, probability, probability_bank)
    assert first.status_code == 200 and first.json()["independent_score"] == 100
    saved_probability_feedback = copy.deepcopy(first.json()["feedback"])
    discrete_bank = publication.questions_for(SUBJECT)
    common_id = topic + "-01"
    assert probability_bank[common_id]["prompt"] != discrete_bank[common_id]["prompt"]
    assert probability_bank[common_id]["stage_index"] == 0
    assert discrete_bank[common_id]["stage_index"] == 2
    discrete = start(client, SUBJECT, 2, topic)
    assert discrete["scope"] == "stage" and discrete["stage_index"] == 2
    assert all(
        not {"answer", "solution", "proof_dependencies", "proof_rationales"}.intersection(q)
        for q in discrete["questions"]
    )
    result = submit(client, discrete, discrete_bank)
    assert result.status_code == 200 and result.json()["independent_score"] == 100
    for subject, stage, expected in [
        ("probability", 0, 1),
        (SUBJECT, 0, 0),
        (SUBJECT, 1, 0),
        (SUBJECT, 2, 1),
    ]:
        readiness = client.get(f"/api/roadmaps/{subject}/exam-readiness?stage_index={stage}")
        assert readiness.status_code == 200
        assert readiness.json()["ready_lessons"] == expected
    recovered = client.get(f"/api/roadmaps/assessments/{probability['id']}")
    assert recovered.status_code == 200
    assert recovered.json()["result"]["feedback"] == saved_probability_feedback


@pytest.mark.parametrize("mode", ["practice", "diagnostic"])
def test_real_combinatorics_assignment_survives_invalid_replacement_without_key_leakage(
    client, tmp_path, monkeypatch, mode
):
    payload = {"mode": mode, "stage_index": 2, "request_id": str(uuid4())}
    if mode == "practice":
        payload["topic_slug"] = STAGE["lessons"][0]["topic_slug"]
    response = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload)
    assert response.status_code == 201, response.text
    session = response.json()
    bank = publication.questions_for(SUBJECT)
    raw = {
        "revision": 1,
        "answers": [{"question_id": session["questions"][0]["id"], "answer": "[1/"}],
    }
    assert (
        client.put(f"/api/roadmaps/assessments/{session['id']}/draft", json=raw).status_code == 200
    )
    copied_stages = tmp_path / "private-stages"
    shutil.copytree(publication.STAGES_ROOT, copied_stages)
    (copied_stages / "discrete-math-stage-3.json").write_text(
        "{bad PRIVATE_COMBINATORICS", encoding="utf-8"
    )
    with monkeypatch.context() as patch:
        patch.setattr(publication, "STAGES_ROOT", copied_stages)
        publication.curriculum.cache_clear()
        try:
            unavailable = client.get("/api/roadmaps/curriculum")
            assert (
                unavailable.status_code == 503 and "PRIVATE_COMBINATORICS" not in unavailable.text
            )
            fresh = client.post(
                f"/api/roadmaps/{SUBJECT}/assessments",
                json={**payload, "request_id": str(uuid4())},
            )
            assert fresh.status_code == 503
            replay = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload)
            assert replay.status_code == 200
            assert replay.json()["questions"] == session["questions"]
            assert replay.json()["draft"]["answers"] == raw["answers"]
            result = submit(client, session, bank)
            assert result.status_code == 200 and result.json()["score"] == 100
            if mode == "diagnostic":
                assert result.json()["progress"] is None
                assert all(
                    topic["study_url"] is None
                    for topic in result.json()["diagnostic_summary"]["topics"]
                )
            recovered = client.get(f"/api/roadmaps/assessments/{session['id']}")
            assert recovered.status_code == 200
            assert recovered.json()["result"]["feedback"] == result.json()["feedback"]
        finally:
            publication.curriculum.cache_clear()
    publication.curriculum.cache_clear()
