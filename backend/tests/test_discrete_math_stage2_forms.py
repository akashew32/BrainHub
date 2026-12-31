"""Real stage-two alternate selection, privacy, qualification and frozen evidence."""

import copy
import json
import shutil
from datetime import datetime
from uuid import uuid4

import pytest

from app.api import learning
from app.services import question_forms
from app.services.curriculum import grade, public_lesson, public_question, questions_for, stage_for
from app.services.question_forms import family_id, practice_families

NOW = datetime(2026, 10, 1, 12)
SLUG = "discrete-math"


def start(client, topic, **extra):
    return client.post(
        f"/api/roadmaps/{SLUG}/assessments",
        json={"mode": "practice", "stage_index": 1, "topic_slug": topic, **extra},
    )


def answers(session, bank):
    return [
        {"question_id": q["id"], "answer": bank[q["id"]]["answer"]} for q in session["questions"]
    ]


def test_stage_two_release_adds_only_24_forms_and_preserves_every_original_reserved_identity():
    stage = stage_for(SLUG, 1)
    bank = questions_for(SLUG)
    originals = {q["id"]: q for lesson in stage["lessons"] for q in lesson["questions"]}
    later = {qid: q for qid, q in bank.items() if q["stage_index"] == 1}
    assert len(later) == 84 and len(originals) == 60
    assert {qid for qid, q in later.items() if q["exam"]} == {
        qid for qid, q in originals.items() if q["exam"]
    }
    assert len({qid for qid in later if qid.endswith("--alt-01")}) == 24
    assert sum(q["stage_index"] == 0 for q in bank.values()) == 84
    assert len(practice_families(later)) == 48
    for lesson in stage["lessons"]:
        pools = practice_families(bank, topic_slug=lesson["topic_slug"])
        assert len(pools) == 8 and sorted(map(len, pools.values())) == [1] * 4 + [2] * 4
        public = public_lesson(SLUG, lesson)
        assert (
            public["question_count"],
            public["practice_count"],
            public["practice_form_count"],
            public["alternate_form_count"],
        ) == (10, 8, 12, 4)
        for parent in lesson["questions"]:
            assert all(later[parent["id"]][key] == value for key, value in parent.items())
    for qid, form in later.items():
        assert grade(form, form["answer"]) == (True, None)
        projection = public_question(form)
        assert projection["family_id"] == family_id(form)
        assert not {
            "answer",
            "solution",
            "proof_dependencies",
            "proof_rationales",
            "exam",
        }.intersection(projection)
        if qid.endswith("--alt-01"):
            parent = originals[form["family_id"]]
            assert not parent["exam"] and parent["kind"] != "proof"
            assert all(form[key] == parent[key] for key in ("kind", "concept", "difficulty"))


def test_integer_membership_vectors_matrices_and_path_conventions_use_the_real_grader():
    bank = questions_for(SLUG)
    expected = {
        "set-operations-and-identities-01--alt-01": ["0", "0", "1", "0", "0", "1"],
        "set-operations-and-identities-02--alt-01": "12",
        "set-operations-and-identities-06--alt-01": [
            ["0", "1"],
            ["1", "1"],
            ["0", "0"],
            ["0", "0"],
        ],
        "cartesian-products-and-power-sets-02--alt-01": ["2", "1", "0"],
        "cartesian-products-and-power-sets-07--alt-01": "16",
        "injective-surjective-and-bijective-maps-06--alt-01": ["3", "5"],
        "closures-and-transitive-reduction-01--alt-01": [
            ["1", "1", "1"],
            ["1", "1", "1"],
            ["0", "0", "0"],
        ],
        "closures-and-transitive-reduction-04--alt-01": ["6", "8"],
        "closures-and-transitive-reduction-05--alt-01": ["3", "2"],
    }
    for qid, answer in expected.items():
        assert grade(bank[qid], answer) == (True, None), qid
    matrix = bank["set-operations-and-identities-06--alt-01"]
    for answer in [
        [[0, 1], [1, 1]],
        [[1, 1], [0, 1], [0, 0], [0, 0]],
        [[0, 2], [2, 2], [0, 0], [0, 0]],
        [[True, 1], [1, 1], [0, 0], [0, 0]],
    ]:
        assert grade(matrix, answer) != (True, None)
    closure = bank["closures-and-transitive-reduction-01--alt-01"]
    assert grade(closure, [[1, 1, 1], [1, 1, 1], [0, 0, 1]]) != (True, None)
    assert grade(bank["injective-surjective-and-bijective-maps-06--alt-01"], [5, 3]) != (True, None)


def test_all_six_second_stage_full_family_sets_qualify_without_affecting_foundation(
    client, monkeypatch
):
    monkeypatch.setattr(learning, "utc_now", lambda: NOW)
    bank = questions_for(SLUG)
    for lesson in stage_for(SLUG, 1)["lessons"]:
        first = start(client, lesson["topic_slug"])
        second = start(client, lesson["topic_slug"])
        assert first.status_code == second.status_code == 201
        old = {q["family_id"]: q["id"] for q in first.json()["questions"]}
        new = {q["family_id"]: q["id"] for q in second.json()["questions"]}
        assert old.keys() == new.keys() and len(new) == 8
        assert sum(old[family] != new[family] for family in old) == 4
        assert sum(qid.endswith("--alt-01") for qid in new.values()) == 4
        assert all(not bank[qid]["exam"] and bank[qid]["stage_index"] == 1 for qid in new.values())
        result = client.post(
            f"/api/roadmaps/assessments/{second.json()['id']}/submit",
            json={"answers": answers(second.json(), bank)},
        )
        assert result.status_code == 200, result.text
        assert result.json()["independent_score"] == 100
        assert {q["family_id"] for q in result.json()["feedback"]} == set(new)
        assert result.json()["progress"]["status"] == "completed"
    later = client.get(f"/api/roadmaps/{SLUG}/exam-readiness?stage_index=1").json()
    foundation = client.get(f"/api/roadmaps/{SLUG}/exam-readiness").json()
    third = client.get(f"/api/roadmaps/{SLUG}/exam-readiness?stage_index=2").json()
    assert later["eligible"] and later["ready_lessons"] == 6
    assert not foundation["eligible"] and foundation["ready_lessons"] == 0
    assert not third["eligible"] and third["ready_lessons"] == 0
    exam = client.post(f"/api/roadmaps/{SLUG}/assessments", json={"mode": "exam", "stage_index": 1})
    assert exam.status_code == 201
    assert len(exam.json()["questions"]) == 12
    assert all(
        bank[q["id"]]["exam"] and not q["id"].endswith("--alt-01") for q in exam.json()["questions"]
    )


def test_new_form_assignment_replay_raw_draft_hints_and_grading_survive_current_form_corruption(
    client, monkeypatch
):
    monkeypatch.setattr(learning, "utc_now", lambda: NOW)
    bank = questions_for(SLUG)
    topic = stage_for(SLUG, 1)["lessons"][0]["topic_slug"]
    assert start(client, topic).status_code == 201
    token = str(uuid4())
    response = start(client, topic, request_id=token)
    assert response.status_code == 201
    frozen = response.json()
    alt = next(
        q for q in frozen["questions"] if q["id"].endswith("--alt-01") and q["kind"] == "matrix"
    )
    raw = {
        "answers": [{"question_id": alt["id"], "answer": [["1/(", ""], ["-", "2"]]}],
        "revision": 2,
    }
    assert (
        client.put(f"/api/roadmaps/assessments/{frozen['id']}/draft", json=raw).status_code == 200
    )
    reader = question_forms._read_forms
    monkeypatch.setattr(
        question_forms,
        "_read_forms",
        lambda path, *args: (
            {"invalid": True} if path.name == "discrete-math-stage-2.json" else reader(path, *args)
        ),
    )
    assert start(client, topic, request_id=str(uuid4())).status_code == 503
    replay = start(client, topic, request_id=token)
    assert replay.status_code == 200 and replay.json()["id"] == frozen["id"]
    assert (
        replay.json()["questions"] == frozen["questions"]
        and replay.json()["draft"]["answers"] == raw["answers"]
    )
    recovered = client.get(f"/api/roadmaps/assessments/{frozen['id']}")
    assert recovered.status_code == 200 and recovered.json()["questions"] == frozen["questions"]
    hint = client.post(
        f"/api/roadmaps/assessments/{frozen['id']}/questions/{alt['id']}/hints", json={"index": 1}
    )
    assert hint.status_code == 200
    result = client.post(
        f"/api/roadmaps/assessments/{frozen['id']}/submit", json={"answers": answers(frozen, bank)}
    )
    assert result.status_code == 200 and result.json()["score"] == 100
    feedback = next(row for row in result.json()["feedback"] if row["question_id"] == alt["id"])
    assert (
        feedback["expected_answer"] == bank[alt["id"]]["answer"]
        and feedback["family_id"] == alt["family_id"]
    )
    assert client.get(f"/api/roadmaps/assessments/{frozen['id']}").json()["result"] == result.json()


@pytest.mark.parametrize(
    "mutation", ["reserved", "family", "proof_parent", "shape", "duplicate", "private"]
)
def test_bad_later_forms_fail_closed_without_changing_originals_or_exposing_private_data(
    monkeypatch, mutation
):
    reader = question_forms._read_forms
    path = question_forms.FORMS_ROOT / "stages" / "discrete-math-stage-2.json"
    data = copy.deepcopy(reader(path, 0, 0))
    form = data["forms"][0]
    if mutation == "reserved":
        form["exam"] = True
    elif mutation == "family":
        form["family_id"] = "propositional-logic-01"
    elif mutation == "proof_parent":
        form["family_id"] = next(
            q["id"]
            for lesson in stage_for(SLUG, 1)["lessons"]
            for q in lesson["questions"]
            if q["kind"] == "proof"
        )
    elif mutation == "shape":
        form["answer"] = [form["answer"]]
    elif mutation == "duplicate":
        data["forms"][1] = copy.deepcopy(form)
    else:
        form["private_helper_key"] = "never-public"
    monkeypatch.setattr(
        question_forms,
        "_read_forms",
        lambda filename, *args: data if filename.name == path.name else reader(filename, *args),
    )
    with pytest.raises(Exception) as error:
        questions_for(SLUG)
    assert error.value.status_code == 503
    assert "never-public" not in str(error.value)
    assert len(stage_for(SLUG, 1)["lessons"]) == 6


def test_original_frozen_session_survives_first_publication_of_the_new_forms(
    client, monkeypatch, tmp_path
):
    monkeypatch.setattr(learning, "utc_now", lambda: NOW)
    published = question_forms.FORMS_ROOT
    before = tmp_path / "before-publication"
    shutil.copytree(published, before)
    (before / "stages" / "discrete-math-stage-2.json").unlink()
    monkeypatch.setattr(question_forms, "FORMS_ROOT", before)
    original_bank = questions_for(SLUG)
    topic = stage_for(SLUG, 1)["lessons"][5]["topic_slug"]
    token = str(uuid4())
    response = start(client, topic, request_id=token)
    assert response.status_code == 201
    original = response.json()
    assert all(not q["id"].endswith("--alt-01") for q in original["questions"])
    monkeypatch.setattr(question_forms, "FORMS_ROOT", published)
    next_session = start(client, topic)
    assert next_session.status_code == 201
    assert sum(q["id"].endswith("--alt-01") for q in next_session.json()["questions"]) == 4
    replay = start(client, topic, request_id=token)
    assert replay.status_code == 200 and replay.json()["questions"] == original["questions"]
    result = client.post(
        f"/api/roadmaps/assessments/{original['id']}/submit",
        json={"answers": answers(original, original_bank)},
    )
    assert result.status_code == 200 and result.json()["independent_score"] == 100
    assert all(not row["question_id"].endswith("--alt-01") for row in result.json()["feedback"])


def test_unsubmitted_alternate_assignment_and_owned_export_keep_private_keys_hidden(
    client, monkeypatch
):
    monkeypatch.setattr(learning, "utc_now", lambda: NOW)
    topic = stage_for(SLUG, 1)["lessons"][5]["topic_slug"]
    assert start(client, topic).status_code == 201
    response = start(client, topic)
    assert response.status_code == 201
    session = response.json()
    assert sum(q["id"].endswith("--alt-01") for q in session["questions"]) == 4
    for question in session["questions"]:
        assert (
            not {"answer", "expected_answer", "solution", "exam", "proof_dependencies"}
            & question.keys()
        )
        assert question["hints"] == [] and question["hint_count"] >= 2
    exported = client.get("/api/roadmaps/data/export")
    assert exported.status_code == 200
    saved = next(
        row for row in exported.json()["data"]["assessments"] if row["id"] == session["id"]
    )
    assert saved["result"] is None
    serialized = json.dumps(exported.json())
    assert all(
        secret not in serialized
        for secret in [
            "question_snapshot",
            "expected_answer",
            "proof_dependencies",
            "Removing an element does not recursively",
        ]
    )
    assert all(
        question["solution"] not in serialized
        for qid, question in questions_for(SLUG).items()
        if qid.endswith("--alt-01") and question["stage_index"] == 1
    )
