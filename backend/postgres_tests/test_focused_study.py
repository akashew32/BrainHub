"""Real PostgreSQL races bind an idempotent start to its frozen topic set."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi import HTTPException, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from app.api import learning
from app.db.base import RoadmapAssessmentSession
from app.services.curriculum import stage_for
from app.services.local_profile import resolve_local_user


@pytest.mark.parametrize("same_focus", [True, False])
def test_racing_start_replays_same_focus_or_conflicts_without_duplicate_assignment(
    migrated_db, monkeypatch, same_focus
):
    monkeypatch.setattr(learning, "utc_now", lambda: datetime(2026, 12, 14, 12))
    barrier = Barrier(2)

    class RacingSession(Session):
        def scalar(self, statement, *args, **kwargs):
            result = super().scalar(statement, *args, **kwargs)
            descriptions = getattr(statement, "column_descriptions", ())
            if (
                descriptions
                and descriptions[0].get("entity") is RoadmapAssessmentSession
                and not self.info.get("waited")
            ):
                self.info["waited"] = True
                assert result is None
                barrier.wait(timeout=20)
            return result

    factory = sessionmaker(
        migrated_db.engine, class_=RacingSession, autoflush=False, expire_on_commit=False
    )
    with Session(migrated_db.engine) as db:
        owner = resolve_local_user(db).id
    subject = "calculus"
    focus = [stage_for(subject, index)["lessons"][0]["topic_slug"] for index in (0, 2)]
    token = str(uuid4())

    def allocate(index):
        requested = list(reversed(focus)) if index else focus
        if not same_focus and index:
            requested = [focus[0]]
        payload = learning.StartAssessment(
            mode="study", budget_minutes=5, study_topics=requested, request_id=token
        )
        response = Response(status_code=201)
        with factory() as db:
            try:
                result = learning.start_assessment(subject, payload, db, response)
                return response.status_code, result
            except HTTPException as error:
                return error.status_code, None

    with ThreadPoolExecutor(max_workers=2) as executor:
        responses = list(executor.map(allocate, range(2)))
    assert sorted(status for status, _ in responses) == ([200, 201] if same_focus else [201, 409])
    successful = [result for _, result in responses if result is not None]
    assert len({result["id"] for result in successful}) == 1
    if same_focus:
        assert successful[0]["questions"] == successful[1]["questions"]
        assert successful[0]["study_plan"] == successful[1]["study_plan"]
    with Session(migrated_db.engine) as db:
        rows = list(db.scalars(select(RoadmapAssessmentSession)))
        assert len(rows) == 1 and rows[0].user_id == owner
        assert rows[0].start_request_id == token
        assert db.scalar(select(func.count()).select_from(RoadmapAssessmentSession)) == 1
        frozen = rows[0].question_snapshot["study_plan"]
        assert (
            sorted(topic["topic_slug"] for topic in frozen["focus"]["topics"])
            == frozen["requested_study_topics"]
        )
        assert all(
            "answer" not in question for result in successful for question in result["questions"]
        )
