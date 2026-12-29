"""Small canonical local-profile identity for browser-owned planning data."""

from typing import Any

from fastapi import APIRouter, HTTPException, Response

from app.api.routes import Database, get_local_user
from app.services.spaced_review import utc_naive

router = APIRouter(prefix="/api/roadmaps", tags=["Local profile"])


@router.get("/profile")
def current_profile(db: Database, response: Response) -> dict[str, Any]:
    try:
        owner = get_local_user(db)
    except HTTPException as error:
        error.headers = {**(error.headers or {}), "Cache-Control": "private, no-store"}
        raise
    response.headers["Cache-Control"] = "private, no-store"
    return {
        "version": 1,
        "profile": {
            "id": owner.id,
            "name": owner.name,
            "created_at": utc_naive(owner.created_at).isoformat() + "Z",
        },
    }
