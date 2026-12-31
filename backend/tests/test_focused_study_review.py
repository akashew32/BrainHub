"""Focused-study edge regressions: malformed Unicode and committed-winner outage."""

from copy import deepcopy
from datetime import datetime
from uuid import uuid4

import pytest
from fastapi import HTTPException, Response
from sqlalchemy import func, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session
from starlette.responses import JSONResponse

from app.api import data as data_api
from app.api import learning, learning_dashboard
from app.api import study as study_api
from app.db.base import RoadmapAssessmentSession, User
from app.db.session import SessionLocal, engine
from app.services.curriculum import stage_for
from app.services.study_focus import public_study_focus, study_context_projection

NOW = datetime(2026, 12, 14, 12)
SUBJECT = "calculus"


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch):
    for module in (learning, learning_dashboard, study_api, data_api):
        monkeypatch.setattr(module, "utc_now", lambda: NOW)


def focus():
    return [stage_for(SUBJECT, index)["lessons"][0]["topic_slug"] for index in (0, 2)]


@pytest.mark.parametrize("title", ["broken\ud800", "broken\udfff"])
def test_frozen_focus_rejects_non_utf8_title_and_preserves_history_export(client, title):
    token = str(uuid4())
    payload = {"mode": "study", "budget_minutes": 5, "study_topics": focus(), "request_id": token}
    created = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload)
    assert created.status_code == 201, created.text
    session = created.json()
    with SessionLocal() as db:
        saved = db.get(RoadmapAssessmentSession, session["id"])
        frozen = deepcopy(saved.question_snapshot)
        frozen["study_plan"]["focus"]["topics"][0]["title"] = title
        saved.question_snapshot = frozen
        db.commit()
        with pytest.raises(HTTPException) as error:
            public_study_focus(saved)
        assert error.value.status_code == 409
        safe = study_context_projection(saved)
        assert safe == {"study_focus_unavailable": True}
        assert JSONResponse(safe).body == b'{"study_focus_unavailable":true}'
    assert client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload).status_code == 409
    assert client.get(f"/api/roadmaps/assessments/{session['id']}").status_code == 409
    history = client.get("/api/roadmaps/assessment-sessions?state=all")
    assert history.status_code == 200
    row = next(item for item in history.json()["items"] if item["id"] == session["id"])
    assert row["study_focus_unavailable"] is True and row["open_url"] is None
    archive = client.get("/api/roadmaps/data/export")
    assert archive.status_code == 200
    row = next(
        item for item in archive.json()["data"]["assessments"] if item["id"] == session["id"]
    )
    assert row["study_focus_unavailable"] is True and "study_focus" not in row
    JSONResponse(archive.json())  # Actual UTF-8 serialization must remain valid.


def test_frozen_focus_preserves_valid_nonascii_title(client):
    payload = {"mode": "study", "budget_minutes": 5, "study_topics": focus()}
    session = client.post(f"/api/roadmaps/{SUBJECT}/assessments", json=payload).json()
    title = "Valid π and 😀"
    with SessionLocal() as db:
        saved = db.get(RoadmapAssessmentSession, session["id"])
        frozen = deepcopy(saved.question_snapshot)
        frozen["study_plan"]["focus"]["topics"][0]["title"] = title
        saved.question_snapshot = frozen
        db.commit()
        projected = public_study_focus(saved)
        assert projected["topics"][0]["title"] == title
        assert title.encode("utf-8") in JSONResponse(projected).body
    assert client.get(f"/api/roadmaps/assessments/{session['id']}").status_code == 200


@pytest.mark.parametrize(
    "case", ["same", "reordered", "changed", "no_winner", "foreign_winner", "lookup_failure"]
)
def test_committed_winner_after_initial_miss_is_rechecked_once_on_publication_outage(
    client, monkeypatch, case
):
    # This deterministically places a real independent DB commit exactly between
    # the losing request's actual initial SELECT miss and its publication read.
    client.get("/api/stats")
    if case == "foreign_winner":
        with SessionLocal() as db:
            db.add(User(id=2, name="Other owner"))
            db.commit()
    requested = focus()
    token = str(uuid4())
    winner = None

    def unavailable():
        raise HTTPException(503, "Publication unavailable during the race.")

    class MissThenCommitSession(Session):
        def scalar(self, statement, *args, **kwargs):
            nonlocal winner
            descriptions = getattr(statement, "column_descriptions", ())
            if (
                case == "lookup_failure"
                and self.info.get("owned_lookups") == 1
                and descriptions
                and descriptions[0].get("entity") is RoadmapAssessmentSession
            ):
                self.info["owned_lookups"] += 1
                raise OperationalError(
                    "SELECT saved request", {}, RuntimeError("Temporary read failure")
                )
            result = super().scalar(statement, *args, **kwargs)
            descriptions = getattr(statement, "column_descriptions", ())
            if descriptions and descriptions[0].get("entity") is RoadmapAssessmentSession:
                self.info["owned_lookups"] = self.info.get("owned_lookups", 0) + 1
                if not self.info.get("committed_after_miss"):
                    self.info["committed_after_miss"] = True
                    assert result is None
                    if case != "no_winner":
                        with Session(
                            engine, autoflush=False, expire_on_commit=False
                        ) as independent:
                            response = Response(status_code=201)
                            winner = learning.start_assessment(
                                SUBJECT,
                                learning.StartAssessment(
                                    mode="study",
                                    budget_minutes=5,
                                    study_topics=requested,
                                    request_id=token,
                                ),
                                independent,
                                response,
                            )
                            assert response.status_code == 201
                        if case == "foreign_winner":
                            with SessionLocal() as foreign:
                                foreign.get(RoadmapAssessmentSession, winner["id"]).user_id = 2
                                foreign.commit()
                    monkeypatch.setattr(learning, "curriculum", unavailable)
            return result

    submitted = (
        requested[:1]
        if case == "changed"
        else list(reversed(requested))
        if case == "reordered"
        else requested
    )
    with MissThenCommitSession(engine, autoflush=False, expire_on_commit=False) as losing:
        response = Response(status_code=201)
        payload = learning.StartAssessment(
            mode="study", budget_minutes=5, study_topics=submitted, request_id=token
        )
        if case in {"same", "reordered"}:
            replay = learning.start_assessment(SUBJECT, payload, losing, response)
            assert response.status_code == 200 and replay["id"] == winner["id"]
            assert replay["questions"] == winner["questions"]
            assert replay["study_plan"] == winner["study_plan"]
        else:
            with pytest.raises(HTTPException) as error:
                learning.start_assessment(SUBJECT, payload, losing, response)
            assert error.value.status_code == (409 if case == "changed" else 503)
            if case == "foreign_winner":
                assert winner["id"] not in error.value.detail
        assert losing.info["owned_lookups"] == 2
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(RoadmapAssessmentSession)) == (
            0 if case == "no_winner" else 1
        )
        if case == "foreign_winner":
            assert db.scalar(select(RoadmapAssessmentSession.user_id)) == 2

    if case == "lookup_failure":
        # A later retry can still use the committed frozen winner during the
        # publication outage; the failed best-effort read lost no assignment.
        retried = client.post(
            f"/api/roadmaps/{SUBJECT}/assessments",
            json={
                "mode": "study",
                "budget_minutes": 5,
                "study_topics": requested,
                "request_id": token,
            },
        )
        assert retried.status_code == 200 and retried.json()["id"] == winner["id"]
