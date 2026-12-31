"""Read-only archives of owned data, with explicit public-field projections."""

from __future__ import annotations

import copy
import csv
import io
import json
from datetime import datetime
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db.base import (
    Attempt,
    GameSession,
    RoadmapAssessmentSession,
    RoadmapBookmark,
    RoadmapLessonNote,
    RoadmapQuestionAttempt,
    RoadmapQuestionNote,
    RoadmapTopicProgress,
    StudyPreferences,
    User,
    UserGameStats,
)
from app.services.assessment_sessions import assessment_state
from app.services.bookmarks import serialize_bookmark
from app.services.spaced_review import utc_naive


def _date(value: datetime | None) -> str | None:
    return utc_naive(value).isoformat() + "Z" if value is not None else None


def _columns(row: Any, names: tuple[str, ...]) -> dict[str, Any]:
    return {
        name: _date(value)
        if isinstance(value := getattr(row, name), datetime)
        else copy.deepcopy(value)
        for name in names
    }


def _fields(value: Any, names: tuple[str, ...]) -> dict[str, Any]:
    return (
        {name: copy.deepcopy(value[name]) for name in names if name in value}
        if isinstance(value, dict)
        else {}
    )


def _recording(value: Any) -> dict[str, Any] | None:
    if not isinstance(value, dict):
        return None
    result = _fields(value, ("version", "truncated"))
    intervals = value.get("intervals")
    result["intervals"] = (
        [_fields(item, ("start_at", "end_at")) for item in intervals if isinstance(item, dict)]
        if isinstance(intervals, list)
        else []
    )
    return result


def _draft(session: RoadmapAssessmentSession) -> dict[str, Any]:
    result = _fields(session.draft, ("revision", "time_spent_seconds"))
    if not isinstance(session.draft, dict):
        return result
    answers = session.draft.get("answers")
    result["answers"] = (
        [
            _fields(item, ("question_id", "answer"))
            for item in answers
            if isinstance(item, dict) and item.get("question_id") in session.question_ids
        ]
        if isinstance(answers, list)
        else []
    )
    if "time_recording" in session.draft:
        result["time_recording"] = _recording(session.draft["time_recording"])
    return result


def _feedback(value: dict[str, Any]) -> dict[str, Any]:
    result = _fields(
        value,
        (
            "question_id",
            "prompt",
            "concept",
            "correct",
            "submitted_answer",
            "expected_answer",
            "solution",
            "topic_slug",
            "hints_used",
            "assistance",
        ),
    )
    details = value.get("proof_details")
    if isinstance(details, dict):
        projected = _fields(
            details,
            (
                "first_divergence",
                "correct_prefix_length",
                "total_steps",
                "explanation",
            ),
        )
        for key in ("submitted_steps", "expected_steps"):
            steps = details.get(key)
            projected[key] = (
                [
                    _fields(step, ("step", "text", "justification"))
                    for step in steps
                    if isinstance(step, dict)
                ]
                if isinstance(steps, list)
                else []
            )
        edges = details.get("violated_dependencies")
        if isinstance(edges, list):
            projected["violated_dependencies"] = [
                _fields(edge, ("step", "requires")) for edge in edges if isinstance(edge, dict)
            ]
        result["proof_details"] = projected
    return result


def _completed_result(session: RoadmapAssessmentSession) -> dict[str, Any] | None:
    # Feedback comes only from stored results. Frozen focus is separately
    # projected through its explicit public fields; definitions are never copied.
    if session.completed_at is None or not isinstance(session.result, dict):
        return None
    stored = session.result
    result = _fields(
        stored,
        (
            "score",
            "passed",
            "assistance",
            "hints_used",
            "independent_score",
            "independent_passed",
            "correct",
            "total",
            "recorded_seconds",
        ),
    )
    result.update(session_id=session.id, mode=session.mode)
    feedback = stored.get("feedback")
    result["feedback"] = (
        [
            _feedback(item)
            for item in feedback
            if isinstance(item, dict) and item.get("question_id") in session.question_ids
        ]
        if isinstance(feedback, list)
        else []
    )
    diagnostic = stored.get("diagnostic_summary")
    if isinstance(diagnostic, dict):
        summary = _fields(diagnostic, ("version", "notice", "recommended_topics"))
        topics = diagnostic.get("topics")
        summary["topics"] = (
            [
                _fields(
                    item,
                    (
                        "topic_slug",
                        "title",
                        "correct",
                        "total",
                        "priority",
                        "guidance",
                        "study_url",
                    ),
                )
                for item in topics
                if isinstance(item, dict)
            ]
            if isinstance(topics, list)
            else []
        )
        result["diagnostic_summary"] = summary
    study = stored.get("study_summary")
    if isinstance(study, dict):
        from app.services.study_focus import study_context_projection

        summary = _fields(study, ("version", "notice", "correct", "total"))
        summary["reason_counts"] = _fields(study.get("reason_counts"), ("due", "weak", "next"))
        summary["focus"] = study_context_projection(session).get("study_focus")
        result["study_summary"] = summary
    return result


def _assessment(session: RoadmapAssessmentSession, now: datetime) -> dict[str, Any]:
    result = _columns(
        session,
        (
            "id",
            "roadmap_slug",
            "topic_slug",
            "stage_index",
            "mode",
            "question_ids",
            "started_at",
            "completed_at",
            "expires_at",
            "hint_revision",
            "recorded_seconds",
        ),
    )
    result.update(
        scope="roadmap" if session.mode in {"review", "study"} else "stage",
        state=assessment_state(session, now=now),
        draft=_draft(session),
        recorded_intervals=_recording(session.recorded_intervals),
        result=_completed_result(session),
    )
    from app.services.study_focus import study_context_projection
    from app.services.targeted_review import review_context_projection

    result.update(review_context_projection(session))
    result.update(study_context_projection(session))
    usage = session.hint_usage
    result["hint_usage"] = (
        {
            key: value
            for key, value in usage.items()
            if key in session.question_ids and type(value) is int and value >= 0
        }
        if isinstance(usage, dict)
        else None
    )
    return result


def _build_export(db: Session, user_id: int, now: datetime) -> dict[str, Any]:
    owner = db.get(User, user_id)
    if owner is None:
        raise HTTPException(409, "The local profile is unavailable. No archive was generated.")

    def owned(model: Any, order: Any) -> list[Any]:
        return list(db.scalars(select(model).where(model.user_id == user_id).order_by(order)))

    preferences = db.get(StudyPreferences, user_id)
    bookmarks = [serialize_bookmark(row) for row in owned(RoadmapBookmark, RoadmapBookmark.id)]
    data = {
        "preferences": _columns(
            preferences,
            (
                "goal_minutes",
                "session_minutes",
                "preferred_roadmap_slug",
                "revision",
                "updated_at",
            ),
        )
        if preferences
        else None,
        "bookmarks": bookmarks,
        "assessments": [
            _assessment(row, now)
            for row in owned(RoadmapAssessmentSession, RoadmapAssessmentSession.id)
        ],
        "answers": [
            _columns(
                row,
                (
                    "session_id",
                    "roadmap_slug",
                    "topic_slug",
                    "question_id",
                    "concept",
                    "answer",
                    "correct",
                    "hints_used",
                    "created_at",
                ),
            )
            for row in owned(RoadmapQuestionAttempt, RoadmapQuestionAttempt.id)
        ],
        "progress": [
            _columns(
                row,
                (
                    "roadmap_slug",
                    "topic_slug",
                    "status",
                    "quiz_score",
                    "quiz_attempts",
                    "independent_score",
                    "mastery_version",
                    "time_spent_seconds",
                    "last_viewed_at",
                    "completed_at",
                ),
            )
            for row in owned(RoadmapTopicProgress, RoadmapTopicProgress.id)
        ],
        "profile_lesson_notes": [
            _columns(
                row, ("roadmap_slug", "topic_slug", "text", "revision", "created_at", "updated_at")
            )
            for row in owned(RoadmapLessonNote, RoadmapLessonNote.id)
        ],
        "reflections": [
            _columns(
                row,
                (
                    "roadmap_slug",
                    "question_id",
                    "text",
                    "revision",
                    "created_at",
                    "updated_at",
                ),
            )
            for row in owned(RoadmapQuestionNote, RoadmapQuestionNote.id)
        ],
        "game_attempts": [
            _columns(
                row,
                (
                    "id",
                    "game_slug",
                    "difficulty",
                    "score",
                    "duration_ms",
                    "won",
                    "metrics",
                    "created_at",
                ),
            )
            for row in owned(Attempt, Attempt.id)
        ],
        # Game state and generation seeds can reveal an unfinished game's secrets.
        "game_sessions": [
            _columns(
                row,
                (
                    "id",
                    "game_slug",
                    "difficulty",
                    "completed",
                    "started_at",
                ),
            )
            for row in owned(GameSession, GameSession.id)
        ],
        "game_stats": [
            _columns(
                row,
                (
                    "game_slug",
                    "attempts",
                    "best_score",
                    "average_score",
                    "total_duration_ms",
                ),
            )
            for row in owned(UserGameStats, UserGameStats.id)
        ],
    }
    counts = {key: len(value) for key, value in data.items() if isinstance(value, list)}
    counts["saved_bookmarks"] = sum(bool(row["bookmarked"]) for row in bookmarks)
    payload = {
        "format": "brainhub-learning-data",
        "version": 1,
        "exported_at": _date(now),
        "profile": _columns(owner, ("id", "name", "created_at")),
        "counts": counts,
        "data": data,
    }
    # Reject unsupported legacy values instead of producing an invalid or partial JSON archive.
    try:
        json.dumps(payload, allow_nan=False)
    except (ValueError, TypeError) as error:
        raise HTTPException(
            409, "Saved data contains an unsupported value. No partial archive was generated."
        ) from error
    return payload


def learning_export(db: Session, user_id: int, *, now: datetime) -> dict[str, Any]:
    """Use an independent coherent read transaction, without consuming caller writes."""
    if db.new or db.dirty or db.deleted:
        raise HTTPException(409, "Finish the pending changes before creating a learning archive.")
    engine = db.get_bind().engine
    if engine.dialect.name == "sqlite" and engine.url.database in {None, "", ":memory:"}:
        raise HTTPException(503, "A learning archive requires a persistent database connection.")
    try:
        with engine.connect() as connection:
            dialect = connection.dialect.name
            if dialect == "postgresql":
                connection = connection.execution_options(
                    isolation_level="REPEATABLE READ",
                    postgresql_readonly=True,
                )
            elif dialect == "sqlite":
                # sqlite3 legacy transaction mode does not BEGIN for a SELECT by itself.
                connection.exec_driver_sql("BEGIN")
            else:
                raise HTTPException(
                    503, "A consistent learning archive is unavailable for this database."
                )
            with Session(bind=connection, expire_on_commit=False) as snapshot:
                return _build_export(snapshot, user_id, now)
    except SQLAlchemyError as error:
        raise HTTPException(
            503, "The learning archive is temporarily unavailable. Please retry."
        ) from error


def _csv_cell(value: Any) -> str:
    text = "" if value is None else str(value)
    # CSV quoting alone does not stop spreadsheet formula interpretation.
    if text.startswith(("\t", "\r", "\n")) or text.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + text
    return text


def answer_csv(payload: dict[str, Any]) -> str:
    stream = io.StringIO(newline="")
    writer = csv.writer(stream)
    fields = (
        "session_id",
        "roadmap_slug",
        "topic_slug",
        "question_id",
        "concept",
        "answer_json",
        "correct",
        "hints_used",
        "created_at",
    )
    writer.writerow(fields)
    for row in payload["data"]["answers"]:
        values = dict(row)
        values["answer_json"] = json.dumps(row["answer"], ensure_ascii=False, allow_nan=False)
        values["correct"] = "true" if row["correct"] else "false"
        writer.writerow([_csv_cell(values.get(name)) for name in fields])
    return stream.getvalue()
