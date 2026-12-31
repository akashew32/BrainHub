"""Bounded publication coverage and authoritative current owned stage readiness."""

from __future__ import annotations

import json
import re
from datetime import datetime
from typing import Any
from urllib.parse import quote

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.services.curriculum import CATALOG_PATH, PASS_SCORE, curriculum, stages_for
from app.services.exam_readiness import readiness_for_stage
from app.services.spaced_review import utc_naive

NOTICE = (
    "Readiness uses your current complete lesson practice and recorded assistance. "
    "Short study, review, diagnostic scores and progress summaries do not establish it. "
    "Preparation guidance is advisory; every lesson remains available to browse."
)
UNAVAILABLE = "Current independent readiness could not be confirmed. Refresh to retry."
SUBJECTS = frozenset(
    {"probability", "linear-algebra", "calculus", "real-analysis", "discrete-math"}
)


def coverage_for_user(db: Session, user_id: int | None, *, now: datetime) -> dict[str, Any]:
    """Reuse exam readiness for at most 50 canonical stages under one owner/time.

    Publication failures propagate before any outline label is emitted. A local
    form failure affects readiness of that authored stage, not its availability.
    No progress cache, result flag, client claim or replacement grading is used.
    """
    published = curriculum()
    try:
        catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))["roadmaps"]
        if (
            not isinstance(catalog, dict)
            or set(catalog) != SUBJECTS
            or set(published) != SUBJECTS
            or any(
                not isinstance(topics, list)
                or len(topics) != 60
                or any(
                    not isinstance(topic, str)
                    or len(topic) > 160
                    or re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", topic) is None
                    for topic in topics
                )
                or len(set(topics)) != 60
                for topics in catalog.values()
            )
        ):
            raise ValueError("Invalid canonical coverage catalog")
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise HTTPException(503, "The published mathematics coverage is unavailable.") from error
    reference = utc_naive(now)
    subjects = []
    for slug, topic_slugs in catalog.items():
        released = {stage["stage_index"]: stage for stage in stages_for(slug, data=published[slug])}
        if any(
            [lesson["topic_slug"] for lesson in stage["lessons"]]
            != topic_slugs[index * 6 : (index + 1) * 6]
            for index, stage in released.items()
        ):
            raise HTTPException(503, "The published mathematics coverage is unavailable.")
        subject_url = f"/roadmaps/{quote(slug, safe='')}"
        stages = []
        for index in range(10):
            authored = index in released
            readiness = None
            error_message = None
            state = "profile_needed" if authored else "not_applicable"
            if authored and user_id is not None:
                try:
                    readiness = readiness_for_stage(
                        db, user_id, slug, stage_index=index, now=reference
                    )
                    state = "available"
                except HTTPException as error:
                    if error.status_code not in {404, 409, 503}:
                        raise
                    state = "unavailable"
                    error_message = UNAVAILABLE
            stages.append(
                {
                    "stage_index": index,
                    "topic_slugs": topic_slugs[index * 6 : (index + 1) * 6],
                    "availability": "authored" if authored else "outline",
                    "stage_url": f"{subject_url}#stage-{index + 1}",
                    "exam_url": (
                        f"{subject_url}/exam" + (f"?stage={index + 1}" if index else "")
                        if authored
                        else None
                    ),
                    "readiness_state": state,
                    "readiness": readiness,
                    "error": error_message,
                }
            )
        subjects.append({"slug": slug, "stages": stages})
    return {
        "version": 1,
        "basis": "owned_current_full_practice",
        "generated_at": reference.isoformat() + "Z",
        "pass_score": PASS_SCORE,
        "profile_state": "available" if user_id is not None else "uninitialized",
        "notice": NOTICE,
        "roadmaps": subjects,
    }
