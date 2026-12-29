"""Exercise every genuinely published later stage through its learner-facing API."""

import pytest

from app.services.curriculum import curriculum, grade, questions_for, stages_for

RELEASES = [
    (slug, stage)
    for slug, subject in curriculum().items()
    for stage in stages_for(slug, data=subject)
    if stage["stage_index"] > 0
]


@pytest.mark.parametrize(
    "slug,stage",
    RELEASES,
    ids=[f"{slug}-stage-{stage['stage_index'] + 1}" for slug, stage in RELEASES],
)
def test_real_published_stage_teaches_grades_and_unlocks_only_its_own_exam(client, slug, stage):
    index = stage["stage_index"]
    bank = questions_for(slug)
    topics = {lesson["topic_slug"] for lesson in stage["lessons"]}

    def readiness(stage_index):
        response = client.get(f"/api/roadmaps/{slug}/exam-readiness?stage_index={stage_index}")
        assert response.status_code == 200, response.text
        return response.json()

    def start(mode, topic=None):
        payload = {"mode": mode, "stage_index": index}
        if topic:
            payload["topic_slug"] = topic
        response = client.post(f"/api/roadmaps/{slug}/assessments", json=payload)
        assert response.status_code == 201, response.text
        session = response.json()
        assert session["scope"] == "stage" and session["stage_index"] == index
        assert {q["topic_slug"] for q in session["questions"]} <= topics
        assert all("answer" not in q and "solution" not in q for q in session["questions"])
        return session

    def submit(session):
        response = client.post(
            f"/api/roadmaps/assessments/{session['id']}/submit",
            json={
                "answers": [
                    {"question_id": q["id"], "answer": bank[q["id"]]["answer"]}
                    for q in session["questions"]
                ]
            },
        )
        assert response.status_code == 200, response.text
        result = response.json()
        assert result["score"] == 100
        return result

    assert readiness(index)["ready_lessons"] == readiness(0)["ready_lessons"] == 0
    denied = client.post(
        f"/api/roadmaps/{slug}/assessments", json={"mode": "exam", "stage_index": index}
    )
    assert denied.status_code == 409
    for ordinal, lesson in enumerate(stage["lessons"], start=1):
        unverified = client.patch(
            f"/api/roadmaps/{slug}/topics/{lesson['topic_slug']}",
            json={"status": "completed", "quiz_score": 100},
        )
        assert unverified.status_code == 422
        response = client.get(f"/api/roadmaps/{slug}/lessons/{lesson['topic_slug']}")
        assert response.status_code == 200, response.text
        public = response.json()
        assert public["stage_index"] == index and public["practice_count"] == 8
        assert "questions" not in public
        assert public["sources"] == stage["sources"]
        for question in lesson["questions"]:
            assert grade(question, question["answer"]) == (True, None), question["id"]
        practice = start("practice", lesson["topic_slug"])
        assert len(practice["questions"]) == 8
        assert all(not bank[q["id"]]["exam"] for q in practice["questions"])
        result = submit(practice)
        assert result["independent_score"] == 100 and result["progress"] is not None
        assert readiness(index)["ready_lessons"] == ordinal
        assert readiness(0)["ready_lessons"] == 0

    assert readiness(index)["eligible"] is True
    exam = start("exam")
    assert len(exam["questions"]) == 12
    assert {q["topic_slug"] for q in exam["questions"]} == topics
    assert all(bank[q["id"]]["exam"] and q["hint_count"] == 0 for q in exam["questions"])
    submit(exam)
    diagnostic = start("diagnostic")
    assert len(diagnostic["questions"]) == 12
    assert all(not bank[q["id"]]["exam"] and q["hint_count"] == 0 for q in diagnostic["questions"])
    result = submit(diagnostic)
    assert result["progress"] is None
    assert {topic["topic_slug"] for topic in result["diagnostic_summary"]["topics"]} == topics
    assert readiness(index)["ready_lessons"] == 6 and readiness(0)["ready_lessons"] == 0
