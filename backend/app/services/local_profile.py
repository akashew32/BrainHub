"""Resolve one durable local owner; this is local profile identity, not authentication."""

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.base import LocalProfile, User

MAX_BOOTSTRAP_ATTEMPTS = 3
PRIVATE_HEADERS = {"Cache-Control": "private, no-store"}


def _mapped_user(db: Session) -> User | None:
    # An outer join distinguishes an absent mapping from a dangling mapping.
    # Never silently select another owner if an established link is corrupt.
    row = db.execute(
        select(LocalProfile.id, User)
        .outerjoin(User, User.id == LocalProfile.user_id)
        .where(LocalProfile.id == 1)
    ).one_or_none()
    if row is None:
        return None
    user: User | None = row[1]
    if user is None:
        raise HTTPException(
            503,
            "The local profile is unavailable because its linked user is missing.",
            headers=PRIVATE_HEADERS,
        )
    return user


def read_local_user(db: Session) -> User | None:
    """Read only the established canonical owner, without bootstrap or fallback.

    A passive coverage view must neither create identity nor infer ownership from
    unrelated users. An absent mapping is unknown owned evidence, not zero work.
    """
    with db.no_autoflush:
        return _mapped_user(db)


def resolve_local_user(db: Session) -> User:
    """Read the canonical owner, atomically initializing it on a clean Session.

    HTTP handlers and seed resolve identity before application mutations. A
    missing mapping must not commit/rollback work that a caller already began,
    including writes it may already have flushed. Pending ORM mutations are
    rejected without touching them. Reading an existing mapping never commits
    or rolls back the caller's transaction.
    """
    caller_transaction = db.in_transaction()
    if db.new or db.dirty or db.deleted:
        raise HTTPException(
            409,
            "Resolve the local profile before starting other database changes.",
            headers=PRIVATE_HEADERS,
        )
    last_error: Exception | None = None
    for _ in range(MAX_BOOTSTRAP_ATTEMPTS):
        try:
            with db.no_autoflush:
                user = _mapped_user(db)
                if user is not None:
                    return user
                if caller_transaction:
                    raise HTTPException(
                        409,
                        "Resolve the local profile before starting other database changes.",
                        headers=PRIVATE_HEADERS,
                    )
                user = db.scalar(select(User).order_by(User.id).limit(1))
            if user is None:
                user = User(name=get_settings().demo_user_name)
                db.add(user)
                db.flush()
            db.add(LocalProfile(id=1, user_id=user.id))
            # Both the new User (when needed) and the singleton link commit
            # together. A losing singleton insert must undo its extra User.
            db.commit()
            with db.no_autoflush:
                canonical = _mapped_user(db)
            if canonical is not None:
                return canonical
            # A concurrent administrative deletion must not return the
            # speculative candidate even after a successful commit.
            raise HTTPException(503, "The local profile is unavailable.", headers=PRIVATE_HEADERS)
        except (IntegrityError, OperationalError) as error:
            if caller_transaction:
                # The caller owns its transaction, even when this read fails.
                # It must decide whether to roll back its pre-existing work.
                raise HTTPException(
                    503,
                    "The local profile cannot be read right now. Retry this request.",
                    headers={**PRIVATE_HEADERS, "Retry-After": "1"},
                ) from error
            # PostgreSQL uniqueness/serialization failures require rollback
            # before another query; SQLite busy failures require a fresh tx.
            db.rollback()
            last_error = error
    raise HTTPException(
        503,
        "The local profile is initializing or busy. Retry this request.",
        headers={**PRIVATE_HEADERS, "Retry-After": "1"},
    ) from last_error
