"""Canonical, read-only identity used to namespace browser-owned planning lists."""

from datetime import datetime

from sqlalchemy import func, select

from app.db.base import LocalProfile, RoadmapBookmark, RoadmapTopicProgress, User
from app.db.session import SessionLocal


def test_profile_has_only_public_identity_and_private_no_store_header(client):
    response = client.get("/api/roadmaps/profile")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-store"
    payload = response.json()
    assert set(payload) == {"version", "profile"}
    assert payload["version"] == 1
    assert set(payload["profile"]) == {"id", "name", "created_at"}
    with SessionLocal() as db:
        owner = db.get(User, payload["profile"]["id"])
        assert owner is not None
        assert payload["profile"]["name"] == owner.name
        assert payload["profile"]["created_at"] == owner.created_at.isoformat() + "Z"


def test_profile_uses_canonical_mapping_not_first_user_or_query_claim(client):
    assert client.get("/api/roadmaps/profile").status_code == 200
    with SessionLocal() as db:
        original = db.scalar(select(LocalProfile))
        assert original is not None
        db.add(
            User(
                id=41,
                name="Canonical second profile",
                created_at=datetime(2026, 9, 12, 1, 2, 3, 123456),
            )
        )
        db.commit()
        original.user_id = 41
        db.commit()
    response = client.get("/api/roadmaps/profile?user_id=1&profile_id=1")
    assert response.json() == {
        "version": 1,
        "profile": {
            "id": 41,
            "name": "Canonical second profile",
            "created_at": "2026-09-12T01:02:03.123456Z",
        },
    }
    with SessionLocal() as db:
        assert db.scalar(select(LocalProfile.user_id)) == 41
        assert db.scalar(select(func.count()).select_from(User)) == 2


def test_repeated_reads_preserve_owned_bookmarks_progress_and_user_identity(client):
    first = client.get("/api/roadmaps/profile").json()
    owner = first["profile"]["id"]
    with SessionLocal() as db:
        db.add(
            RoadmapTopicProgress(
                user_id=owner,
                roadmap_slug="probability",
                topic_slug="sum-and-product-rules",
                status="in_progress",
                quiz_score=0,
                time_spent_seconds=17,
            )
        )
        db.add(
            RoadmapBookmark(
                user_id=owner,
                roadmap_slug="probability",
                topic_slug="sum-and-product-rules",
                bookmarked=True,
                revision=1,
            )
        )
        db.commit()
    for _ in range(3):
        assert client.get("/api/roadmaps/profile").json() == first
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(User)) == 1
        assert db.scalar(select(RoadmapTopicProgress.time_spent_seconds)) == 17
        assert db.scalar(select(RoadmapBookmark.bookmarked)) is True
        assert db.scalar(select(RoadmapBookmark.revision)) == 1


def test_profile_rename_preserves_creation_identity(client):
    before = client.get("/api/roadmaps/profile").json()["profile"]
    with SessionLocal() as db:
        owner = db.get(User, before["id"])
        assert owner is not None
        owner.name = "Renamed learner"
        db.commit()
    after = client.get("/api/roadmaps/profile").json()["profile"]
    assert after == {**before, "name": "Renamed learner"}


def test_dangling_profile_fails_without_selecting_another_user(client):
    assert client.get("/api/roadmaps/profile").status_code == 200
    with SessionLocal() as db:
        mapping = db.scalar(select(LocalProfile))
        assert mapping is not None
        mapping.user_id = 99999
        db.commit()
    response = client.get("/api/roadmaps/profile")
    assert response.status_code == 503
    assert response.headers["cache-control"] == "private, no-store"
    with SessionLocal() as db:
        assert db.scalar(select(LocalProfile.user_id)) == 99999
        assert db.scalar(select(func.count()).select_from(User)) == 1


def test_profile_endpoint_has_no_write_methods(client):
    before = client.get("/api/roadmaps/profile").json()
    for method in (client.post, client.put, client.delete):
        assert method("/api/roadmaps/profile").status_code == 405
    assert client.get("/api/roadmaps/profile").json() == before
