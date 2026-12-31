"""Preferences, transparent study recommendations and daily recorded time."""

from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field

from app.api.routes import Database, get_local_user
from app.db.base import utc_now
from app.services.study import preferences_for, save_preferences, study_plan
from app.services.study_focus import normalize_study_topics

router = APIRouter(prefix="/api/roadmaps", tags=["Personal study"])


class PreferencesUpdate(BaseModel):
    model_config = {"extra": "forbid"}
    goal_minutes: int = Field(ge=5, le=120, strict=True)
    session_minutes: int = Field(ge=5, le=60, strict=True)
    preferred_roadmap_slug: str | None = Field(default=None, max_length=80)
    revision: int = Field(ge=0, le=2_147_483_646, strict=True)


@router.get("/study-preferences")
def get_preferences(db: Database, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "private, no-store"
    return preferences_for(db, get_local_user(db).id)


@router.put("/study-preferences")
def put_preferences(payload: PreferencesUpdate, db: Database) -> dict[str, Any]:
    return save_preferences(db, get_local_user(db).id, payload.model_dump(), now=utc_now())


@router.get("/study-plan")
def get_study_plan(
    db: Database,
    response: Response,
    request: Request,
    roadmap_slug: str | None = Query(default=None, min_length=1, max_length=80),
    budget_minutes: int | None = Query(default=None, ge=5, le=60),
    topic: Annotated[list[str] | None, Query(min_length=1, max_length=6)] = None,
) -> dict[str, Any]:
    response.headers["Cache-Control"] = "private, no-store"
    if topic is not None and (
        set(request.query_params) - {"roadmap_slug", "budget_minutes", "topic"}
        or len(request.query_params.getlist("roadmap_slug")) != 1
        or len(request.query_params.getlist("budget_minutes")) > 1
    ):
        raise HTTPException(
            422,
            "Focused previews accept one roadmap, one optional budget, and repeated topic values only.",
        )
    topics = normalize_study_topics(topic)
    return study_plan(
        db,
        get_local_user(db).id,
        roadmap_slug=roadmap_slug,
        budget_minutes=budget_minutes,
        now=utc_now(),
        topics=topics,
    )
