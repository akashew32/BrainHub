"""Opt-in PostgreSQL16/17 fixtures, isolated from tests/conftest.py.

No normal app database is accepted. Each test receives a randomly named schema
inside the explicitly permitted disposable brainhub_test database.
"""

import os
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

import pytest
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL, Engine, make_url
from sqlalchemy.pool import NullPool

from alembic import command
from app.core.config import get_settings

BACKEND = Path(__file__).resolve().parents[1]


@dataclass(frozen=True)
class PostgresDatabase:
    engine: Engine
    url: URL
    schema: str

    def migrate(self, revision: str = "head") -> None:
        config = Config(str(BACKEND / "alembic.ini"))
        config.set_main_option("script_location", str(BACKEND / "alembic"))
        command.upgrade(config, revision)


def assert_disposable(connection) -> None:
    if connection.scalar(text("SELECT current_database()")) != "brainhub_test":
        pytest.fail("PostgreSQL integration tests require current_database() = brainhub_test.")
    version = int(connection.scalar(text("SHOW server_version_num")))
    expected_major = os.environ.get("BRAINHUB_POSTGRES_TEST_MAJOR")
    if expected_major not in {"16", "17"}:
        pytest.fail(
            "Set BRAINHUB_POSTGRES_TEST_MAJOR to the configured supported major (16 or 17)."
        )
    actual_major = version // 10_000
    if actual_major != int(expected_major):
        pytest.fail(
            f"This integration job requires PostgreSQL{expected_major}; connected to major {actual_major}."
        )


@pytest.fixture(scope="session")
def postgres_url():
    raw = os.environ.get("BRAINHUB_POSTGRES_TEST_URL")
    if not raw:
        pytest.skip(
            "Set an explicit disposable PostgreSQL test URL to run these integration tests."
        )
    if os.environ.get("BRAINHUB_ALLOW_DISPOSABLE_POSTGRES_TESTS") != "1":
        pytest.fail("Explicit BRAINHUB_ALLOW_DISPOSABLE_POSTGRES_TESTS=1 is required.")
    url = make_url(raw)
    if url.drivername != "postgresql+psycopg" or url.database != "brainhub_test":
        pytest.fail("Only a postgresql+psycopg URL naming brainhub_test is permitted.")
    if "options" in url.query:
        pytest.fail("The disposable test URL must not supply its own PostgreSQL options.")
    probe = create_engine(url, poolclass=NullPool)
    try:
        with probe.connect() as connection:
            assert_disposable(connection)
    finally:
        probe.dispose()
    return url


@pytest.fixture
def postgres_db(postgres_url, monkeypatch):
    schema = "brainhub_pgtest_" + uuid4().hex
    admin = create_engine(postgres_url, poolclass=NullPool)
    engine = None
    created = False
    try:
        with admin.begin() as connection:
            assert_disposable(connection)
            connection.exec_driver_sql(f'CREATE SCHEMA "{schema}"')
            created = True
        # Override any incoming search_path. Migrations and service-created
        # export connections must use this same private test schema.
        options = f"-csearch_path={schema} -cstatement_timeout=20000 -clock_timeout=10000"
        url = postgres_url.update_query_dict({"options": options})
        # Alembic creates its own Engine. PGOPTIONS gives it the same isolated
        # search_path without putting encoded percent signs in ConfigParser.
        monkeypatch.setenv("DATABASE_URL", postgres_url.render_as_string(hide_password=False))
        monkeypatch.setenv("PGOPTIONS", options)
        get_settings.cache_clear()
        engine = create_engine(url, pool_size=12, max_overflow=4, pool_timeout=20)
        with engine.connect() as connection:
            assert_disposable(connection)
            assert connection.scalar(text("SELECT current_schema()")) == schema
        yield PostgresDatabase(engine=engine, url=url, schema=schema)
    finally:
        if engine is not None:
            engine.dispose()
        get_settings.cache_clear()
        if created:
            with admin.begin() as connection:
                assert_disposable(connection)
                # schema contains only a fixed prefix and a generated UUID;
                # never drop public or a user-provided identifier.
                connection.exec_driver_sql(f'DROP SCHEMA "{schema}" CASCADE')
        admin.dispose()


@pytest.fixture
def migrated_db(postgres_db):
    postgres_db.migrate()
    return postgres_db
