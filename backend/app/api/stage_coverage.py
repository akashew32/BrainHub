"""Passive owned coverage; reading never initializes or mutates a profile."""

from typing import Any

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy.exc import SQLAlchemyError

from app.api.routes import Database
from app.db.base import utc_now
from app.services.local_profile import read_local_user
from app.services.stage_coverage import coverage_for_user

router = APIRouter(prefix="/api/roadmaps", tags=["Stage coverage"])


@router.get("/coverage")
def stage_coverage(db: Database, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "private, no-store"
    try:
        owner = read_local_user(db)
        now = utc_now()
        return coverage_for_user(db, owner.id if owner is not None else None, now=now)
    except HTTPException as error:
        error.headers = {**(error.headers or {}), "Cache-Control": "private, no-store"}
        raise
    except SQLAlchemyError as error:
        raise HTTPException(
            503,
            "Owned readiness is unavailable right now. Refresh to retry.",
            headers={"Cache-Control": "private, no-store"},
        ) from error
