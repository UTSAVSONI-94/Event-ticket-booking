from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema, DropSchema

from alembic import command
from app.core.config import get_settings
from app.core.security import issue_access_token
from app.db.session import get_session
from app.main import app
from app.models import User


def validate_test_url(development_url: str, test_url: str | None) -> URL:
    if test_url is None:
        raise ValueError(
            "Set TEST_DATABASE_URL to the dedicated local PostgreSQL test database."
        )
    target = make_url(test_url)
    if (
        target.drivername != "postgresql+psycopg"
        or target.host not in {"localhost", "127.0.0.1", "::1"}
        or target.database != "tickets_test"
        or target.username != "tickets_test"
        or target.query
        or target.database == make_url(development_url).database
    ):
        raise ValueError(
            "Tests require the separate local tickets_test PostgreSQL database."
        )
    return target


@pytest.fixture(scope="session")
def test_engine() -> Iterator[Engine]:
    settings = get_settings()
    test_url = settings.test_database_url
    target = validate_test_url(
        settings.database_url.get_secret_value(),
        test_url.get_secret_value() if test_url is not None else None,
    )
    schema = f"pytest_{uuid4().hex}"
    engine = create_engine(target, connect_args={"options": f"-csearch_path={schema}"})
    try:
        with engine.begin() as connection:
            connection.execute(CreateSchema(schema))
        try:
            config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
            with engine.begin() as connection:
                config.attributes["connection"] = connection
                command.upgrade(config, "head")
            yield engine
        finally:
            # Drop only the disposable schema created by this fixture.
            with engine.begin() as connection:
                connection.execute(DropSchema(schema, cascade=True))
    finally:
        engine.dispose()


@contextmanager
def isolated_session(engine: Engine) -> Iterator[Session]:
    with engine.connect() as connection, connection.begin() as transaction:
        try:
            with Session(
                bind=connection, join_transaction_mode="create_savepoint"
            ) as session:
                yield session
        finally:
            transaction.rollback()


@pytest.fixture
def db_session(test_engine: Engine) -> Iterator[Session]:
    with isolated_session(test_engine) as session:
        yield session


@pytest.fixture
def event_auth(db_session, monkeypatch):
    monkeypatch.setenv("JWT_SECRET", "test-only-key-for-isolated-event-tests")
    get_settings.cache_clear()
    admin = User(
        name="Admin", email="admin@example.com", password_hash="unused", role="admin"
    )
    user = User(name="User", email="user@example.com", password_hash="unused")
    db_session.add_all([admin, user])
    db_session.commit()
    try:
        yield {
            "admin": {"Authorization": f"Bearer {issue_access_token(admin.id)}"},
            "user": {"Authorization": f"Bearer {issue_access_token(user.id)}"},
        }
    finally:
        get_settings.cache_clear()


@pytest.fixture
def event_client(db_session, event_auth):
    app.dependency_overrides[get_session] = lambda: db_session
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.pop(get_session)
