"""Canonical local-profile notes with exact text, owner guards and atomic revisions."""

from datetime import datetime
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.engine import CursorResult
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from app.db.base import LocalProfile, RoadmapLessonNote, User
from app.services.local_profile import PRIVATE_HEADERS, read_local_user, resolve_local_user
from app.services.roadmaps import ROADMAP_TOPICS
from app.services.spaced_review import utc_naive

MAX_TEXT = 4000
MAX_REVISION = 2_147_483_647
CONFLICT = "The profile note changed. Review its latest saved text before saving again. Your browser editor is unchanged."


def error(status: int, message: str) -> HTTPException:
    return HTTPException(status, message, headers=PRIVATE_HEADERS)


def profile_identity(owner: User) -> dict[str, Any]:
    return {
        "id": owner.id,
        "name": owner.name,
        "created_at": utc_naive(owner.created_at).isoformat(timespec="microseconds") + "Z",
    }


def _validate_topic(roadmap_slug: str, topic_slug: str) -> None:
    # Stable canonical catalog includes all 300 topics, including outline workspaces.
    # Teaching publication state must never hide an existing canonical note.
    if (
        not isinstance(roadmap_slug, str)
        or not isinstance(topic_slug, str)
        or topic_slug not in ROADMAP_TOPICS.get(roadmap_slug, ())
    ):
        raise error(404, "Choose a canonical lesson topic from its own roadmap.")


def serialize_note(
    row: RoadmapLessonNote | None, roadmap_slug: str, topic_slug: str
) -> dict[str, Any]:
    return {
        "lesson_id": roadmap_slug + ":" + topic_slug,
        "roadmap_slug": roadmap_slug,
        "topic_slug": topic_slug,
        "text": row.text if row else "",
        "revision": row.revision if row else 0,
        "exists": row is not None,
        "created_at": utc_naive(row.created_at).isoformat(timespec="microseconds") + "Z"
        if row
        else None,
        "updated_at": utc_naive(row.updated_at).isoformat(timespec="microseconds") + "Z"
        if row
        else None,
    }


def _row(db: Session, owner: int, roadmap_slug: str, topic_slug: str) -> RoadmapLessonNote | None:
    return db.scalar(
        select(RoadmapLessonNote)
        .where(
            RoadmapLessonNote.user_id == owner,
            RoadmapLessonNote.roadmap_slug == roadmap_slug,
            RoadmapLessonNote.topic_slug == topic_slug,
        )
        .execution_options(populate_existing=True)
    )


def get_note(db: Session, roadmap_slug: str, topic_slug: str) -> dict[str, Any]:
    _validate_topic(roadmap_slug, topic_slug)
    owner = resolve_local_user(db)
    return {
        "version": 1,
        "profile": profile_identity(owner),
        "note": serialize_note(
            _row(db, owner.id, roadmap_slug, topic_slug), roadmap_slug, topic_slug
        ),
    }


def list_notes(db: Session, *, existing_only: bool = False) -> dict[str, Any]:
    if existing_only and (db.new or db.dirty or db.deleted):
        raise error(
            409,
            "Finish pending database changes before reading profile notes. No notes were changed.",
        )
    owner = read_local_user(db) if existing_only else resolve_local_user(db)
    if owner is None:
        return {"version": 1, "profile_state": "uninitialized", "profile": None, "items": []}
    with db.no_autoflush:
        rows = list(
            db.scalars(
                select(RoadmapLessonNote)
                .where(RoadmapLessonNote.user_id == owner.id)
                .order_by(RoadmapLessonNote.roadmap_slug, RoadmapLessonNote.topic_slug)
                .execution_options(populate_existing=True)
            )
        )
    return {
        "version": 1,
        **({"profile_state": "available"} if existing_only else {}),
        "profile": profile_identity(owner),
        "items": [serialize_note(row, row.roadmap_slug, row.topic_slug) for row in rows],
    }


def _save_note(
    db: Session,
    roadmap_slug: str,
    topic_slug: str,
    *,
    text: str,
    revision: int,
    expected_profile: dict[str, Any],
    now: datetime,
) -> dict[str, Any]:
    _validate_topic(roadmap_slug, topic_slug)
    if (
        not isinstance(text, str)
        or len(text) > MAX_TEXT
        or "\x00" in text
        or any(0xD800 <= ord(char) <= 0xDFFF for char in text)
        or type(revision) is not int
        or not 0 <= revision <= MAX_REVISION
    ):
        raise error(
            422,
            "Use valid Unicode note text up to 4000 characters, without NUL, and an integer revision.",
        )
    # Resolve/bootstrap before any writes, then lock the singleton mapping. The
    # no-op update serializes SQLite as well as PostgreSQL without changing its value.
    resolve_local_user(db)
    db.execute(
        update(LocalProfile).where(LocalProfile.id == 1).values(user_id=LocalProfile.user_id)
    )
    owner = resolve_local_user(db)
    db.refresh(owner)
    identity = profile_identity(owner)
    if (
        not isinstance(expected_profile, dict)
        or type(expected_profile.get("id")) is not int
        or expected_profile.get("id") != identity["id"]
        or expected_profile.get("created_at") != identity["created_at"]
    ):
        raise error(
            409,
            "The durable local profile changed. Review the current profile note before saving. Your browser text is unchanged.",
        )
    row = _row(db, owner.id, roadmap_slug, topic_slug)
    if row is not None:
        if revision <= row.revision and row.text == text:
            # Same-state retry leaves the note unchanged even if a later
            # revision already saved that exact text. Future revisions are rejected.
            payload = {
                "version": 1,
                "profile": identity,
                "note": serialize_note(row, roadmap_slug, topic_slug),
            }
            db.commit()
            return payload
        if revision != row.revision or revision == MAX_REVISION:
            raise error(409, CONFLICT)
        changed = db.execute(
            update(RoadmapLessonNote)
            .where(
                RoadmapLessonNote.id == row.id,
                RoadmapLessonNote.user_id == owner.id,
                RoadmapLessonNote.revision == revision,
            )
            .values(text=text, revision=revision + 1, updated_at=utc_naive(now))
            .execution_options(synchronize_session=False)
        )
        if not isinstance(changed, CursorResult) or changed.rowcount != 1:
            raise error(409, CONFLICT)
        db.refresh(row)
    else:
        if revision != 0:
            raise error(409, "Review the missing profile note at revision zero before creating it.")
        row = RoadmapLessonNote(
            user_id=owner.id,
            roadmap_slug=roadmap_slug,
            topic_slug=topic_slug,
            text=text,
            revision=1,
            created_at=utc_naive(now),
            updated_at=utc_naive(now),
        )
        db.add(row)
    # Capture the applied version while the owner/write lock is held. A later
    # valid writer must not rewrite the response to this already-committed intent.
    payload = {
        "version": 1,
        "profile": identity,
        "note": serialize_note(row, roadmap_slug, topic_slug),
    }
    db.commit()
    return payload


def save_note(
    db: Session,
    roadmap_slug: str,
    topic_slug: str,
    *,
    text: str,
    revision: int,
    expected_profile: dict[str, Any],
    now: datetime,
) -> dict[str, Any]:
    try:
        return _save_note(
            db,
            roadmap_slug,
            topic_slug,
            text=text,
            revision=revision,
            expected_profile=expected_profile,
            now=now,
        )
    except (IntegrityError, OperationalError) as problem:
        db.rollback()
        raise error(
            409,
            "Profile notes are busy or changed. Review the saved copy and retry without discarding your editor text.",
        ) from problem
