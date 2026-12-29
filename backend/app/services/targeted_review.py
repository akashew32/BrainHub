"""Canonical retrieval scopes and compatible, owned, due-only evidence."""

from __future__ import annotations

import copy
from datetime import datetime
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import RoadmapAssessmentSession, RoadmapQuestionAttempt
from app.services.assessment_sessions import frozen_entries, semantic_fingerprint
from app.services.curriculum import grade, questions_for, stages_for
from app.services.question_forms import unique_families
from app.services.spaced_review import SESSION_LIMIT, ReviewEvidence, build_review_plan

NOTICE = "Focused retrieval updates recall only; it does not complete a lesson or unlock an exam."


def canonical_filters(slug: str, filters: dict[str, Any]) -> dict[str, Any]:
    bank = {qid: q for qid, q in questions_for(slug).items() if q.get("exam") is False}
    stages = {stage["stage_index"] for stage in stages_for(slug)}
    if "stage_index" in filters and filters["stage_index"] not in stages:
        raise HTTPException(422, "Choose a released review stage.")
    scoped = [
        q
        for q in bank.values()
        if "stage_index" not in filters or q["stage_index"] == filters["stage_index"]
    ]
    if "topic_slug" in filters:
        scoped = [q for q in scoped if q["topic_slug"] == filters["topic_slug"]]
        if not scoped:
            raise HTTPException(422, "Choose a released topic within the selected review stage.")
    if "concept" in filters and not any(q["concept"] == filters["concept"] for q in scoped):
        raise HTTPException(
            422, "Choose an exact released concept within the selected review scope."
        )
    return dict(filters)


def compatible(
    session: RoadmapAssessmentSession, attempt: RoadmapQuestionAttempt, question: dict[str, Any]
) -> bool:
    """Frozen semantics, or full legacy graded feedback, must identify this math."""
    try:
        feedback = session.result.get("feedback") if isinstance(session.result, dict) else None
        matches = (
            [
                item
                for item in feedback
                if isinstance(item, dict) and item.get("question_id") == attempt.question_id
            ]
            if isinstance(feedback, list)
            else []
        )
        if (
            len(matches) != 1
            or matches[0].get("submitted_answer") != attempt.answer
            or matches[0].get("correct") is not bool(attempt.correct)
        ):
            return False
        entries = frozen_entries(session)
        if entries is not None:
            entry = entries.get(attempt.question_id)
            return entry is not None and semantic_fingerprint(
                entry["definition"]
            ) == semantic_fingerprint(question)
        item = matches[0]
        return (
            item.get("prompt") == question["prompt"]
            and grade(question, item.get("expected_answer")) == (True, None)
            and (not attempt.correct or grade(question, attempt.answer) == (True, None))
        )
    except (HTTPException, KeyError, ValueError, TypeError):
        return False


def select_targeted(
    db: Session, user_id: int, slug: str, filters: dict[str, Any], *, now: datetime
) -> tuple[list[str], dict[str, Any]]:
    bank = {qid: q for qid, q in questions_for(slug).items() if q.get("exam") is False}
    rows = db.execute(
        select(RoadmapQuestionAttempt, RoadmapAssessmentSession)
        .join(
            RoadmapAssessmentSession,
            RoadmapAssessmentSession.id == RoadmapQuestionAttempt.session_id,
        )
        .where(
            RoadmapQuestionAttempt.user_id == user_id,
            RoadmapAssessmentSession.user_id == user_id,
            RoadmapQuestionAttempt.roadmap_slug == slug,
            RoadmapAssessmentSession.roadmap_slug == slug,
            RoadmapAssessmentSession.completed_at.is_not(None),
            RoadmapAssessmentSession.completed_at <= now,
            RoadmapQuestionAttempt.created_at <= now,
        )
    ).all()
    evidence = []
    for attempt, session in rows:
        question = bank.get(attempt.question_id)
        if (
            question is None
            or attempt.topic_slug != question["topic_slug"]
            or not compatible(session, attempt, question)
        ):
            continue
        evidence.append(
            ReviewEvidence(
                id=attempt.id,
                user_id=user_id,
                roadmap_slug=slug,
                question_id=attempt.question_id,
                correct=bool(attempt.correct),
                hints_used=attempt.hints_used,
                created_at=attempt.created_at,
                mode=session.mode,
            )
        )
    plan = build_review_plan(evidence, {slug: bank}, user_id=user_id, now=now)
    selected = unique_families(
        [
            item["question_id"]
            for item in plan["items"]
            if all(bank[item["question_id"]][key] == value for key, value in filters.items())
        ],
        bank,
    )[:SESSION_LIMIT]
    if not selected:
        raise HTTPException(
            409, "No compatible attempted practice questions are due within this review scope."
        )
    stage = filters.get("stage_index")
    if stage is None:
        matching_stages = {
            q["stage_index"]
            for q in bank.values()
            if all(q[key] == value for key, value in filters.items())
        }
        if len(matching_stages) == 1:
            stage = next(iter(matching_stages))
    topic = filters.get("topic_slug")
    title = next((q["lesson_title"] for q in bank.values() if q["topic_slug"] == topic), None)
    label = " · ".join(
        part
        for part in (
            f"Stage {stage + 1}" if stage is not None else "Across authored stages",
            title,
            filters.get("concept"),
        )
        if part
    )
    return selected, {
        "version": 1,
        "filters": dict(filters),
        "label": label,
        "question_count": len(selected),
        "notice": NOTICE,
    }


def public_review_selection(session: RoadmapAssessmentSession) -> dict[str, Any] | None:
    """Project only explicitly public selection metadata; never question definitions."""
    snapshot = session.question_snapshot
    metadata = snapshot.get("review_selection") if isinstance(snapshot, dict) else None
    if (
        session.mode != "review"
        or not isinstance(snapshot, dict)
        or "review_selection" not in snapshot
    ):
        return None
    if not isinstance(metadata, dict):
        raise HTTPException(409, "This review's saved selection context is unavailable.")
    filters = metadata.get("filters")
    if (
        type(metadata.get("version")) is not int
        or metadata.get("version") != 1
        or not isinstance(filters, dict)
        or type(metadata.get("question_count")) is not int
        or metadata["question_count"] != len(session.question_ids)
        or not 1 <= metadata["question_count"] <= SESSION_LIMIT
        or any(
            not isinstance(metadata.get(key), str) or not 1 <= len(metadata[key]) <= 600
            for key in ("label", "notice")
        )
        or (
            "stage_index" in filters
            and (type(filters["stage_index"]) is not int or not 0 <= filters["stage_index"] <= 9)
        )
        or any(
            key in filters
            and (not isinstance(filters[key], str) or not 1 <= len(filters[key]) <= limit)
            for key, limit in (("topic_slug", 160), ("concept", 200))
        )
    ):
        raise HTTPException(409, "This review's saved selection context is unavailable.")
    return {
        "version": 1,
        "filters": {
            key: copy.deepcopy(filters[key])
            for key in ("stage_index", "topic_slug", "concept")
            if key in filters
        },
        **{key: copy.deepcopy(metadata[key]) for key in ("label", "question_count", "notice")},
    }


def review_context_projection(session: RoadmapAssessmentSession) -> dict[str, Any]:
    """History and export remain readable when a saved scope is damaged."""
    try:
        metadata = public_review_selection(session)
    except (HTTPException, KeyError, TypeError, ValueError):
        return {"review_selection_unavailable": True}
    return {"review_selection": metadata} if metadata is not None else {}
