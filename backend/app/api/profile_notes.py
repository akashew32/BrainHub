"""Explicit optional copies for the canonical durable local profile."""

from typing import Any

from fastapi import APIRouter, HTTPException, Path, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.exc import SQLAlchemyError

from app.api.routes import Database
from app.db.base import utc_now
from app.services.local_profile import PRIVATE_HEADERS
from app.services.profile_notes import MAX_REVISION, get_note, list_notes, save_note

VALIDATION_FIELDS = frozenset(
    {
        "body",
        "path",
        "query",
        "existing_only",
        "text",
        "revision",
        "expected_profile",
        "id",
        "created_at",
        "roadmap_slug",
        "topic_slug",
    }
)


def private_location(location: Any) -> list[str | int]:
    return [
        item
        if type(item) is int or isinstance(item, str) and item in VALIDATION_FIELDS
        else "field"
        for item in location
    ]


class PrivateNoteRoute(APIRoute):
    def get_route_handler(self):
        original = super().get_route_handler()

        async def private_handler(request: Request):
            try:
                response = await original(request)
            except RequestValidationError as problem:
                return JSONResponse(
                    status_code=422,
                    headers=PRIVATE_HEADERS,
                    content={
                        "detail": [
                            {
                                "loc": private_location(item.get("loc", ())),
                                "msg": str(item.get("msg", "Invalid note")),
                                "type": str(item.get("type", "validation_error")),
                            }
                            for item in problem.errors()
                        ]
                    },
                )
            except HTTPException as problem:
                problem.headers = {**(problem.headers or {}), **PRIVATE_HEADERS}
                raise
            response.headers.update(PRIVATE_HEADERS)
            return response

        return private_handler


router = APIRouter(
    prefix="/api/roadmaps/profile-notes",
    tags=["Profile lesson notes"],
    route_class=PrivateNoteRoute,
)


class ExpectedProfile(BaseModel):
    model_config = {"extra": "forbid"}
    id: int = Field(ge=1, le=MAX_REVISION, strict=True)
    created_at: str = Field(min_length=20, max_length=40, strict=True)


class NoteUpdate(BaseModel):
    model_config = {"extra": "forbid"}
    text: str = Field(max_length=4000, strict=True)
    revision: int = Field(ge=0, le=MAX_REVISION, strict=True)
    expected_profile: ExpectedProfile

    @field_validator("text")
    @classmethod
    def valid_unicode(cls, value: str) -> str:
        if "\x00" in value or any(0xD800 <= ord(char) <= 0xDFFF for char in value):
            raise ValueError("Use valid Unicode note text without NUL characters.")
        return value


@router.get("")
def owned_notes(db: Database, existing_only: bool = False) -> dict[str, Any]:
    try:
        return list_notes(db, existing_only=existing_only)
    except SQLAlchemyError as problem:
        raise HTTPException(
            503, "Profile notes are unavailable right now. Their saved state is unknown."
        ) from problem


@router.get("/{roadmap_slug}/{topic_slug}")
def owned_note(
    db: Database,
    roadmap_slug: str = Path(min_length=1, max_length=80),
    topic_slug: str = Path(min_length=1, max_length=160),
) -> dict[str, Any]:
    return get_note(db, roadmap_slug, topic_slug)


@router.put("/{roadmap_slug}/{topic_slug}")
def update_owned_note(
    payload: NoteUpdate,
    db: Database,
    roadmap_slug: str = Path(min_length=1, max_length=80),
    topic_slug: str = Path(min_length=1, max_length=160),
) -> dict[str, Any]:
    return save_note(
        db,
        roadmap_slug,
        topic_slug,
        text=payload.text,
        revision=payload.revision,
        expected_profile=payload.expected_profile.model_dump(),
        now=utc_now(),
    )
