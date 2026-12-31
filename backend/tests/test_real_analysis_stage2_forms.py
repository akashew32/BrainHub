"""Real stage-two alternate selection, privacy, qualification and frozen evidence."""

import copy
from datetime import datetime
from uuid import uuid4

import pytest

from app.api import learning
from app.services import question_forms
from app.services.curriculum import grade, public_lesson, public_question, questions_for, stage_for
from app.services.question_forms import family_id, practice_families

NOW = datetime(2026, 10, 1, 12)
SLUG = "real-analysis"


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


def test_exact_fractions_negative_vectors_and_strict_boundary_answers_follow_grader_contracts():
    bank = questions_for(SLUG)
    expected = {
        "ordered-field-properties-04--alt-01": "17/30",
        "completeness-axiom-04--alt-01": "17/6",
        "completeness-axiom-08--alt-01": ["-142", "-141"],
        "archimedean-property-08--alt-01": ["-5", "-4"],
        "density-of-rationals-and-irrationals-08--alt-01": "1",
        "construction-of-the-reals-overview-02--alt-01": "9/10000",
        "construction-of-the-reals-overview-04--alt-01": "51",
    }
    for qid, answer in expected.items():
        assert grade(bank[qid], answer) == (True, None), qid
    for qid, wrong in {
        "ordered-field-properties-04--alt-01": "17/30 - 1/1000",
        "completeness-axiom-08--alt-01": ["-141", "-142"],
        "archimedean-property-05--alt-01": "12",
        "density-of-rationals-and-irrationals-04--alt-01": "15",
        "construction-of-the-reals-overview-02--alt-01": "1/1000",
        "construction-of-the-reals-overview-04--alt-01": "50",
    }.items():
        assert grade(bank[qid], wrong) != (True, None), qid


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
    assert later["eligible"] and later["ready_lessons"] == 6
    assert not foundation["eligible"] and foundation["ready_lessons"] == 0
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
    alt = next(q for q in frozen["questions"] if q["id"].endswith("--alt-01"))
    raw = {"answers": [{"question_id": alt["id"], "answer": "1/("}], "revision": 2}
    assert (
        client.put(f"/api/roadmaps/assessments/{frozen['id']}/draft", json=raw).status_code == 200
    )
    reader = question_forms._read_forms
    monkeypatch.setattr(
        question_forms,
        "_read_forms",
        lambda path, *args: (
            {"invalid": True} if path.name == "real-analysis-stage-2.json" else reader(path, *args)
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
    path = question_forms.FORMS_ROOT / "stages" / "real-analysis-stage-2.json"
    data = copy.deepcopy(reader(path, 0, 0))
    form = data["forms"][0]
    if mutation == "reserved":
        form["exam"] = True
    elif mutation == "family":
        form["family_id"] = "the-real-number-line-01"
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


def test_actual_lesson_and_repeated_assignment_routes_expose_no_private_keys(client):
    bank = questions_for(SLUG)
    private = {"answer", "solution", "exam", "tolerance", "proof_dependencies", "proof_rationales"}
    for lesson in stage_for(SLUG, 1)["lessons"]:
        response = client.get(f"/api/roadmaps/{SLUG}/lessons/{lesson['topic_slug']}")
        assert response.status_code == 200
        published = response.json()
        assert not private.intersection(published)
        assert "questions" not in published
        assert (
            published["question_count"],
            published["practice_count"],
            published["practice_form_count"],
            published["alternate_form_count"],
        ) == (10, 8, 12, 4)
        sessions = [start(client, lesson["topic_slug"]).json() for _ in range(2)]
        assert all(not q["id"].endswith("--alt-01") for q in sessions[0]["questions"])
        for session in sessions:
            for question in session["questions"]:
                assert not private.intersection(question)
                assert question["hints"] == []
                assert bank[question["id"]]["stage_index"] == 1
            recovered = client.get(f"/api/roadmaps/assessments/{session['id']}")
            assert recovered.status_code == 200
            assert recovered.json()["questions"] == session["questions"]
            assert recovered.json()["draft"]["answers"] == []


def test_existing_original_assignment_remains_frozen_when_later_form_bank_becomes_invalid(
    client, monkeypatch
):
    bank = questions_for(SLUG)
    topic = stage_for(SLUG, 1)["lessons"][0]["topic_slug"]
    token = str(uuid4())
    first = start(client, topic, request_id=token)
    assert first.status_code == 201
    frozen = first.json()
    assert all(not q["id"].endswith("--alt-01") for q in frozen["questions"])
    reader = question_forms._read_forms
    monkeypatch.setattr(
        question_forms,
        "_read_forms",
        lambda path, *args: (
            {"invalid": True} if path.name == "real-analysis-stage-2.json" else reader(path, *args)
        ),
    )
    assert start(client, topic, request_id=str(uuid4())).status_code == 503
    replay = start(client, topic, request_id=token)
    assert replay.status_code == 200 and replay.json()["questions"] == frozen["questions"]
    submitted = client.post(
        f"/api/roadmaps/assessments/{frozen['id']}/submit",
        json={"answers": answers(frozen, bank)},
    )
    assert submitted.status_code == 200 and submitted.json()["score"] == 100
    recovered = client.get(f"/api/roadmaps/assessments/{frozen['id']}")
    assert recovered.status_code == 200 and recovered.json()["result"] == submitted.json()
