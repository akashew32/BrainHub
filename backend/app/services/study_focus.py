"""Bounded study scope and its publication-independent public frozen projection."""

from __future__ import annotations

import re
from typing import Any

from fastapi import HTTPException

from app.db.base import RoadmapAssessmentSession
from app.services.curriculum import curriculum

SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
UNAVAILABLE = "This study session's saved topic focus is unavailable."


def normalize_study_topics(value: Any) -> list[str] | None:
    """Validate request structure only, before replay; never consult publication.

    Topic membership belongs to new allocation. A retired but well-formed slug
    must still identify an existing frozen request during a publication outage.
    """
    if value is None:
        return None
    if (
        type(value) is not list
        or not 1 <= len(value) <= 6
        or any(
            type(topic) is not str or not 1 <= len(topic) <= 160 or SLUG.fullmatch(topic) is None
            for topic in value
        )
        or len(set(value)) != len(value)
    ):
        raise HTTPException(422, "Choose one to six distinct exact canonical study topic slugs.")
    return sorted(value)


def authored_study_focus(roadmap_slug: str, topics: list[str] | None) -> dict[str, Any] | None:
    topics = normalize_study_topics(topics)
    if topics is None:
        return None
    subject = curriculum().get(roadmap_slug)
    if subject is None:
        raise HTTPException(422, "Topic focus requires an explicit authored roadmap subject.")
    selected = set(topics)
    lessons = [lesson for lesson in subject["lessons"] if lesson["topic_slug"] in selected]
    if len(lessons) != len(selected):
        raise HTTPException(
            422,
            "Choose released authored topics within the selected roadmap; outlines are not study questions.",
        )
    return {
        "version": 1,
        "roadmap_slug": roadmap_slug,
        "topics": [
            {
                "topic_slug": lesson["topic_slug"],
                "title": lesson["title"],
                "stage_index": lesson.get("stage_index", 0),
            }
            for lesson in lessons
        ],
    }


def public_study_focus(session: RoadmapAssessmentSession) -> dict[str, Any] | None:
    """Read only the frozen scope, with an explicit safe field projection."""
    if session.mode != "study":
        return None
    snapshot = session.question_snapshot
    plan = snapshot.get("study_plan") if isinstance(snapshot, dict) else None
    focus = plan.get("focus") if isinstance(plan, dict) else None
    if focus is None:
        if isinstance(plan, dict) and plan.get("requested_study_topics") is not None:
            raise HTTPException(409, UNAVAILABLE)
        return None  # Historical roadmap-wide study metadata has no focus key.
    if (
        not isinstance(plan, dict)
        or not isinstance(focus, dict)
        or type(focus.get("version")) is not int
        or focus["version"] != 1
        or focus.get("roadmap_slug") != session.roadmap_slug
        or type(focus.get("topics")) is not list
        or not 1 <= len(focus["topics"]) <= 6
    ):
        raise HTTPException(409, UNAVAILABLE)
    projected = []
    seen = set()
    for item in focus["topics"]:
        if (
            not isinstance(item, dict)
            or type(item.get("topic_slug")) is not str
            or not 1 <= len(item["topic_slug"]) <= 160
            or SLUG.fullmatch(item["topic_slug"]) is None
            or item["topic_slug"] in seen
            or type(item.get("title")) is not str
            or not 1 <= len(item["title"]) <= 240
            or not item["title"].strip()
            or any(ord(character) < 32 for character in item["title"])
            or type(item.get("stage_index")) is not int
            or not 0 <= item["stage_index"] <= 9
        ):
            raise HTTPException(409, UNAVAILABLE)
        try:
            item["title"].encode("utf-8", errors="strict")
        except UnicodeEncodeError as error:
            raise HTTPException(409, UNAVAILABLE) from error
        seen.add(item["topic_slug"])
        projected.append({key: item[key] for key in ("topic_slug", "title", "stage_index")})
    try:
        requested = normalize_study_topics(plan.get("requested_study_topics"))
    except HTTPException as error:
        raise HTTPException(409, UNAVAILABLE) from error
    if requested != sorted(seen):
        raise HTTPException(409, UNAVAILABLE)
    # Local import avoids a module cycle; this helper never reads current content.
    from app.services.assessment_sessions import frozen_entries

    entries = frozen_entries(session)
    stages = {item["topic_slug"]: item["stage_index"] for item in projected}
    if entries is None or any(
        type(entry["definition"].get("topic_slug")) is not str
        or entry["definition"].get("topic_slug") not in stages
        or type(entry["definition"].get("stage_index", 0)) is not int
        or entry["definition"].get("stage_index", 0) != stages[entry["definition"]["topic_slug"]]
        or entry["definition"].get("exam") is not False
        or entry["presentation"].get("topic_slug") != entry["definition"]["topic_slug"]
        for entry in entries.values()
    ):
        raise HTTPException(409, UNAVAILABLE)
    return {"version": 1, "roadmap_slug": session.roadmap_slug, "topics": projected}


def study_context_projection(session: RoadmapAssessmentSession) -> dict[str, Any]:
    """Damaged scope cannot block owned history/export or leak private helpers."""
    if session.mode != "study":
        return {}
    try:
        return {"study_focus": public_study_focus(session)}
    except (HTTPException, KeyError, TypeError, ValueError):
        return {"study_focus_unavailable": True}
