"""Private authored curriculum and safe deterministic answer evaluation.

Answer keys never leave this module before a learner submits a session. Numeric
input uses the bounded arithmetic grammar; arbitrary source code is never run.
"""

from __future__ import annotations

import copy
import json
import math
import random
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

from fastapi import HTTPException

from app.services.math_input import VERSION, matches_integer, parse_container, parse_number
from app.services.proof_feedback import grade_proof
from app.services.question_forms import add_practice_forms

ROOT = Path(__file__).resolve().parents[1] / "roadmaps" / "curriculum"
STAGES_ROOT = ROOT.parent / "stages"
CATALOG_PATH = ROOT.parent / "catalog.json"
PASS_SCORE = 75
PUBLIC_QUESTION_FIELDS = (
    "id",
    "family_id",
    "kind",
    "prompt",
    "choices",
    "concept",
    "difficulty",
    "topic_slug",
    "lesson_title",
    "math_input_version",
    "answer_format",
)


def public_presentation(presentation: dict[str, Any]) -> dict[str, Any]:
    """Project both fresh and historical presentations through one explicit boundary.

    Adding an internal bank or snapshot field must never publish it by default.
    Hints are intentionally supplied separately from the private definition using
    the session's revealed count. Frozen choice order is preserved here.
    """
    result = {
        key: copy.deepcopy(presentation[key])
        for key in PUBLIC_QUESTION_FIELDS
        if key in presentation
    }
    tolerance = presentation.get("numeric_tolerance")
    if isinstance(tolerance, dict):
        result["numeric_tolerance"] = {
            key: copy.deepcopy(tolerance[key])
            for key in ("absolute", "relative")
            if key in tolerance
        }
    return result


@lru_cache(maxsize=1)
def curriculum() -> dict[str, dict[str, Any]]:
    """Merge published stages without changing stable subject/topic identities.

    The original five stage-zero files retain their historical format. Later
    complete stages use the same schema in a separate private directory. The
    flattened subject lesson list supports subject-wide history/review; stage
    allocation always uses the explicit helpers below.
    """
    try:
        catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))["roadmaps"]
        published: dict[str, list[dict[str, Any]]] = {}
        for path in sorted(ROOT.glob("*.json")):
            published.setdefault(path.stem, []).append(
                _validated_stage(
                    json.loads(path.read_text(encoding="utf-8")), path.stem, 0, catalog
                )
            )
        if set(published) != set(catalog):
            raise ValueError("The original subject release is incomplete.")
        for path in sorted(STAGES_ROOT.glob("*.json")):
            match = re.fullmatch(r"([a-z0-9-]+)-stage-([1-9][0-9]*)\.json", path.name)
            if match is None:
                raise ValueError("A published stage filename is invalid.")
            subject, human_stage = match.groups()
            index = int(human_stage) - 1
            if subject not in published or not 1 <= index <= 9:
                raise ValueError("A published stage identity is invalid.")
            published[subject].append(
                _validated_stage(
                    json.loads(path.read_text(encoding="utf-8")), subject, index, catalog
                )
            )
        result = {}
        for subject, stages in published.items():
            stages.sort(key=lambda stage: stage["stage_index"])
            if len({stage["stage_index"] for stage in stages}) != len(stages):
                raise ValueError("A published stage identity is duplicated.")
            lessons = [lesson for stage in stages for lesson in stage["lessons"]]
            if len({lesson["topic_slug"] for lesson in lessons}) != len(lessons):
                raise ValueError("A published lesson identity is duplicated.")
            ids = [question["id"] for lesson in lessons for question in lesson["questions"]]
            if len(set(ids)) != len(ids):
                raise ValueError("A published question identity is duplicated.")
            result[subject] = {
                **stages[0],
                "lessons": lessons,
                "stages": [
                    {key: value for key, value in stage.items() if key != "lessons"}
                    for stage in stages
                ],
            }
        return result
    except (OSError, ValueError, TypeError, KeyError) as error:
        raise HTTPException(503, "The published mathematics curriculum is unavailable.") from error


def _validated_stage(
    data: Any, subject: str, index: int, catalog: dict[str, list[str]]
) -> dict[str, Any]:
    if (
        not isinstance(data, dict)
        or type(data.get("version")) is not int
        or data["version"] != 1
        or data.get("roadmap_slug") != subject
        or type(data.get("stage_index")) is not int
        or data["stage_index"] != index
        or subject not in catalog
        or not isinstance(data.get("lessons"), list)
        or len(data["lessons"]) != 6
        or not isinstance(data.get("sources"), list)
        or not data["sources"]
        or any(
            not isinstance(source, dict)
            or not isinstance(source.get("title"), str)
            or not source["title"].strip()
            or not isinstance(source.get("url"), str)
            or not source["url"].startswith("https://")
            for source in data["sources"]
        )
    ):
        raise ValueError("A published stage has invalid metadata.")
    expected = catalog[subject][index * 6 : (index + 1) * 6]
    if (
        len(expected) != 6
        or [
            lesson.get("topic_slug") if isinstance(lesson, dict) else None
            for lesson in data["lessons"]
        ]
        != expected
    ):
        raise ValueError("A published stage does not match its canonical topics.")
    enriched = []
    for lesson in data["lessons"]:
        questions = lesson.get("questions")
        if (
            not isinstance(questions, list)
            or len(questions) != 10
            or any(
                not isinstance(question, dict)
                or not isinstance(question.get("id"), str)
                or not 1 <= len(question["id"]) <= 220
                for question in questions
            )
        ):
            raise ValueError("A published lesson has invalid question identities.")
        enriched.append({**lesson, "stage_index": index})
    return {**data, "lessons": enriched}


def stages_for(roadmap_slug: str, *, data: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """Return authored stage views; the flattened list remains authoritative."""
    subject = curriculum().get(roadmap_slug) if data is None else data
    if subject is None:
        return []
    metadata = subject.get("stages")
    if not isinstance(metadata, list):
        metadata = [{key: value for key, value in subject.items() if key != "lessons"}]
    default = subject.get("stage_index", 0)
    return [
        {
            **stage,
            "lessons": [
                lesson
                for lesson in subject.get("lessons", [])
                if isinstance(lesson, dict)
                and lesson.get("stage_index", default) == stage["stage_index"]
            ],
        }
        for stage in sorted(metadata, key=lambda item: item["stage_index"])
    ]


def stage_for(
    roadmap_slug: str, stage_index: int, *, data: dict[str, Any] | None = None
) -> dict[str, Any] | None:
    if type(stage_index) is not int:
        return None
    return next(
        (
            stage
            for stage in stages_for(roadmap_slug, data=data)
            if stage["stage_index"] == stage_index
        ),
        None,
    )


def lesson_for(roadmap_slug: str, topic_slug: str) -> dict[str, Any] | None:
    return next(
        (
            lesson
            for lesson in curriculum().get(roadmap_slug, {}).get("lessons", [])
            if lesson["topic_slug"] == topic_slug
        ),
        None,
    )


def questions_for(roadmap_slug: str) -> dict[str, dict[str, Any]]:
    originals = {
        question["id"]: {
            **question,
            "topic_slug": lesson["topic_slug"],
            "lesson_title": lesson["title"],
            "stage_index": lesson.get("stage_index", 0),
        }
        for lesson in curriculum().get(roadmap_slug, {}).get("lessons", [])
        for question in lesson["questions"]
    }
    try:
        return add_practice_forms(roadmap_slug, originals)
    except (ValueError, OSError, TypeError, KeyError) as error:
        raise HTTPException(
            503, "The current practice forms are unavailable. Please try again later."
        ) from error


def public_question(
    question: dict[str, Any], *, include_hints: bool = True, revealed_hints: int = 0
) -> dict[str, Any]:
    result = public_presentation(question)
    # Fresh input contracts are derived below, never inherited from bank metadata.
    result.pop("numeric_tolerance", None)
    if question["kind"] == "choice":
        result["choices"] = random.SystemRandom().sample(
            question["choices"], k=len(question["choices"])
        )
    available = question.get("hints", []) if include_hints else []
    result["hint_count"] = len(available)
    result["hints"] = available[: max(0, min(revealed_hints, len(available)))]
    integer_answer = question["kind"] == "number" and _integer_key(question["answer"])
    result["math_input_version"] = VERSION
    result["answer_format"] = "integer" if integer_answer else question["kind"]
    if question["kind"] in {"number", "vector", "matrix"}:
        tolerance = 0.0 if integer_answer else _tolerance(question)
        result["numeric_tolerance"] = {"absolute": tolerance, "relative": tolerance}
    return result


def public_lesson(roadmap_slug: str, lesson: dict[str, Any]) -> dict[str, Any]:
    forms = [
        question
        for question in questions_for(roadmap_slug).values()
        if question["topic_slug"] == lesson["topic_slug"] and not question["exam"]
    ]
    index = lesson.get("stage_index", 0)
    stage = stage_for(roadmap_slug, index) or {}
    return {
        **{
            key: copy.deepcopy(lesson[key])
            for key in ("topic_slug", "title", "summary", "objectives")
        },
        "sections": [
            {key: copy.deepcopy(section[key]) for key in ("heading", "body")}
            for section in lesson["sections"]
        ],
        "worked_examples": [
            {key: copy.deepcopy(example[key]) for key in ("prompt", "steps", "result")}
            for example in lesson["worked_examples"]
        ],
        "roadmap_slug": roadmap_slug,
        "stage_index": index,
        "sources": [
            {key: source[key] for key in ("title", "url")} for source in stage.get("sources", [])
        ],
        "practice_count": sum(not question["exam"] for question in lesson["questions"]),
        "question_count": len(lesson["questions"]),
        "practice_form_count": len(forms),
        "alternate_form_count": len(forms)
        - sum(not question["exam"] for question in lesson["questions"]),
        "pass_score": PASS_SCORE,
    }


def numeric(value: Any) -> float:
    """Compatibility wrapper for the versioned bounded arithmetic parser."""
    return parse_number(value)


def _integer_key(value: Any) -> bool:
    return type(value) is int or (
        type(value) is float and math.isfinite(value) and value.is_integer()
    )


def _tolerance(question: dict[str, Any]) -> float:
    return max(0.0, min(float(question.get("tolerance", 1e-6)), 0.001))


def grade(question: dict[str, Any], submitted: Any) -> tuple[bool, str | None]:
    expected = question["answer"]
    kind = question["kind"]
    tolerance = _tolerance(question)
    try:
        if kind == "choice":
            if not isinstance(submitted, str) or submitted not in question["choices"]:
                raise ValueError("Choose one of the listed answers.")
            return submitted == expected, None
        if kind == "proof":
            return grade_proof(question, submitted), None
        if kind == "vector":
            actual_values = parse_container(submitted, "vector")
            if len(actual_values) != len(expected):
                raise ValueError(f"Enter a vector with {len(expected)} entries.")
            expected_values = [numeric(value) for value in expected]
            return all(
                math.isclose(actual, target, rel_tol=tolerance, abs_tol=tolerance)
                for actual, target in zip(actual_values, expected_values, strict=True)
            ), None
        if kind == "matrix":
            actual_rows = parse_container(submitted, "matrix")
            if len(actual_rows) != len(expected) or any(
                len(row) != len(target) for row, target in zip(actual_rows, expected, strict=True)
            ):
                raise ValueError("The matrix dimensions must match the requested result.")
            actual_values = [value for row in actual_rows for value in row]
            expected_values = [numeric(value) for row in expected for value in row]
            return all(
                math.isclose(actual, target, rel_tol=tolerance, abs_tol=tolerance)
                for actual, target in zip(actual_values, expected_values, strict=True)
            ), None
        if _integer_key(expected):
            return matches_integer(submitted, int(expected)), None
        return math.isclose(
            numeric(submitted), numeric(expected), rel_tol=tolerance, abs_tol=tolerance
        ), None
    except ValueError as error:
        return False, str(error)
