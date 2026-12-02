"""Downloads for the canonical local profile; imports never grant learning credit."""

from typing import Any

from fastapi import APIRouter, Response

from app.api.routes import Database, get_local_user
from app.db.base import utc_now
from app.services.data_export import answer_csv, learning_export

router = APIRouter(prefix="/api/roadmaps/data", tags=["Learning data"])


def _headers(name: str) -> dict[str, str]:
    return {
        "Cache-Control": "private, no-store",
        "Content-Disposition": f'attachment; filename="{name}"',
        "X-Content-Type-Options": "nosniff",
    }


@router.get("/export")
def export_learning_data(db: Database, response: Response) -> dict[str, Any]:
    owner = get_local_user(db)
    now = utc_now()
    payload = learning_export(db, owner.id, now=now)
    response.headers.update(_headers(f"brainhub-learning-{now.date().isoformat()}.json"))
    return payload


@router.get("/answers.csv")
def export_answers_csv(db: Database) -> Response:
    owner = get_local_user(db)
    now = utc_now()
    payload = learning_export(db, owner.id, now=now)
    return Response(
        content=answer_csv(payload),
        media_type="text/csv; charset=utf-8",
        headers=_headers(f"brainhub-answers-{now.date().isoformat()}.csv"),
    )
