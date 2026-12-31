"""Real authored sequence/series contracts beyond synthetic two-stage fixtures."""

from collections import Counter
from fractions import Fraction
from itertools import permutations

from app.services.curriculum import curriculum, grade, questions_for, stages_for

SUBJECT = "real-analysis"


def test_every_scrambled_proof_accepts_exactly_its_prerequisite_orders():
    stage = next(s for s in stages_for(SUBJECT) if s["stage_index"] == 2)
    proofs = [q for lesson in stage["lessons"] for q in lesson["questions"] if q["kind"] == "proof"]
    assert len(proofs) == 12
    assert len({tuple(q["answer"]) for q in proofs}) == 12
    for question in proofs:
        count = len(question["choices"])
        natural = list(range(1, count + 1))
        assert grade(question, natural)[0] is False, question["id"]
        for order in permutations(natural):
            permitted = all(
                order.index(a) < order.index(b) for a, b in question["proof_dependencies"]
            )
            assert grade(question, list(order))[0] is permitted, (question["id"], order)


def test_subsequence_inheritance_keeps_the_independent_index_premise_independent():
    bank = questions_for(SUBJECT)
    question = bank["subsequences-and-bolzano-weierstrass-03"]
    original = question["answer"]
    alternate = [original[1], original[0], *original[2:]]
    assert grade(question, original)[0]
    assert grade(question, alternate)[0]


def test_unattained_pairwise_supremum_has_a_different_strict_boundary():
    bank = questions_for(SUBJECT)
    question = bank["monotone-and-cauchy-sequences-03"]
    epsilon = Fraction(1, 10)
    # For every finite m>n>=30, 3/n-3/m < 3/30 = epsilon.
    assert Fraction(3, 30) == epsilon
    for n in range(30, 50):
        for m in (n + 1, 10 * n, 1000 * n):
            assert Fraction(3, n) - Fraction(3, m) < epsilon
    # At the preceding tail index an actual finite pair violates the budget.
    assert Fraction(3, 29) - Fraction(3, 10000) > epsilon
    assert grade(question, 30)[0]
    assert not grade(question, 29)[0]
    assert not grade(question, 31)[0]  # The requested answer is the least N.


def test_bound_only_strict_certificates_do_not_silently_use_a_smaller_actual_error():
    bank = questions_for(SUBJECT)
    for identity, coefficient, scale, offset, epsilon, boundary, first in [
        ("epsilon-definition-of-sequence-limits-07", 2, 1, 0, Fraction(1, 100), 200, 201),
        ("series-and-absolute-convergence-05", 1, 1, 0, Fraction(1, 80), 80, 81),
        ("series-and-absolute-convergence-09", 1, 2, 1, Fraction(1, 25), 12, 13),
    ]:
        assert Fraction(coefficient, scale * boundary + offset) == epsilon
        assert Fraction(coefficient, scale * first + offset) < epsilon
        assert not grade(bank[identity], boundary)[0]
        assert grade(bank[identity], first)[0]


def test_choice_positions_do_not_offer_a_predictable_correct_position():
    stage = next(s for s in stages_for(SUBJECT) if s["stage_index"] == 2)
    positions = Counter(
        q["choices"].index(q["answer"])
        for lesson in stage["lessons"]
        for q in lesson["questions"]
        if q["kind"] == "choice"
    )
    assert positions == Counter({0: 6, 1: 6, 2: 6, 3: 6})
    ordered = [
        q["choices"].index(q["answer"])
        for lesson in stage["lessons"]
        for q in lesson["questions"]
        if q["kind"] == "choice"
    ]
    for period in range(1, 9):
        assert any(value != ordered[index % period] for index, value in enumerate(ordered))


def test_public_stage_three_allocations_do_not_expose_keys_or_gain_earlier_readiness(client):
    subject = curriculum()[SUBJECT]
    stages = {s["stage_index"]: s for s in stages_for(SUBJECT, data=subject)}
    assert set(stages) == {0, 1, 2}
    public = client.get("/api/roadmaps/real-analysis/lessons/limsup-and-liminf")
    assert public.status_code == 200
    assert public.json()["stage_index"] == 2
    assert "questions" not in public.json()
    session = client.post(
        "/api/roadmaps/real-analysis/assessments",
        json={"mode": "practice", "stage_index": 2, "topic_slug": "limsup-and-liminf"},
    )
    assert session.status_code == 201, session.text
    payload = session.json()
    assert payload["scope"] == "stage" and payload["stage_index"] == 2
    assert len(payload["questions"]) == 8
    for question in payload["questions"]:
        assert (
            not {"answer", "solution", "proof_dependencies", "proof_rationales"} & question.keys()
        )
    bank = questions_for(SUBJECT)
    submitted = client.post(
        f"/api/roadmaps/assessments/{payload['id']}/submit",
        json={
            "answers": [
                {"question_id": q["id"], "answer": bank[q["id"]]["answer"]}
                for q in payload["questions"]
            ]
        },
    )
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["independent_score"] == 100
    for index, ready in ((0, 0), (1, 0), (2, 1)):
        response = client.get(f"/api/roadmaps/real-analysis/exam-readiness?stage_index={index}")
        assert response.status_code == 200
        assert response.json()["ready_lessons"] == ready
