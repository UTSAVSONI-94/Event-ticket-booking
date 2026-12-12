from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from sqlalchemy import event as sqlalchemy_event
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import issue_access_token
from app.db.session import get_session
from app.main import app
from app.models import Event, User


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


@pytest.fixture
def event_payload():
    return {
        "event_code": "CONCERT-1",
        "name": "A concert",
        "venue": "City Hall",
        "category": "Music",
        "event_datetime": (datetime.now(UTC) + timedelta(days=5)).isoformat(),
        "ticket_price": "19.95",
        "seats_available": 12,
    }


def test_admin_creates_event(event_client, event_auth, event_payload, db_session):
    response = event_client.post(
        "/api/events", json=event_payload, headers=event_auth["admin"]
    )

    assert response.status_code == 201
    body = response.json()
    event = db_session.get(Event, body["id"])
    assert event is not None
    for field in ("event_code", "name", "venue", "category", "seats_available"):
        assert body[field] == getattr(event, field) == event_payload[field]
    assert datetime.fromisoformat(body["event_datetime"]) == datetime.fromisoformat(
        event_payload["event_datetime"]
    )
    assert body["ticket_price"] == event_payload["ticket_price"]
    assert event.ticket_price == Decimal("19.95")


def test_list_includes_sold_out_events_in_date_and_id_order(
    event_client, event_auth, event_payload
):
    def create(code, date, seats):
        response = event_client.post(
            "/api/events",
            json=event_payload
            | {
                "event_code": code,
                "event_datetime": date.isoformat(),
                "seats_available": seats,
            },
            headers=event_auth["admin"],
        )
        assert response.status_code == 201
        return response.json()

    now = datetime.now(UTC)
    later = create("LATER", now + timedelta(days=2), 5)
    create("PAST", now - timedelta(days=1), 5)
    sold_out = create("SOLD", now + timedelta(days=1), 0)
    same_time = create("SAME", now + timedelta(days=1), 4)

    response = event_client.get("/api/events", headers=event_auth["user"])

    assert response.status_code == 200
    assert response.json() == [sold_out, same_time, later]


@pytest.mark.parametrize(
    ("method", "endpoint"), [("GET", "/api/events"), ("POST", "/api/events")]
)
def test_create_and_list_require_authentication(
    event_client, event_payload, method, endpoint
):
    response = event_client.request(method, endpoint, json=event_payload)
    assert response.status_code == 401


def test_regular_user_cannot_create_event(event_client, event_auth, event_payload):
    response = event_client.post(
        "/api/events", json=event_payload, headers=event_auth["user"]
    )
    assert response.status_code == 403


def test_duplicate_event_code_returns_conflict(
    event_client, event_auth, event_payload, db_session
):
    headers = event_auth["admin"]
    assert (
        event_client.post(
            "/api/events", json=event_payload, headers=headers
        ).status_code
        == 201
    )
    duplicate = event_client.post("/api/events", json=event_payload, headers=headers)
    assert duplicate.status_code == 409
    assert duplicate.json() == {"detail": "Event code is already in use."}
    assert len(db_session.scalars(select(Event)).all()) == 1


@pytest.mark.parametrize(
    ("field", "invalid"),
    [
        ("event_code", " "),
        ("name", " "),
        ("venue", ""),
        ("category", "\t"),
        ("name", "City\x00"),
        ("event_datetime", "tomorrow"),
        ("event_datetime", "2030-12-01T19:00:00"),
        ("event_datetime", 1_920_000_000),
        ("ticket_price", "-0.01"),
        ("ticket_price", "1.123"),
        ("ticket_price", "10000000000.00"),
        ("seats_available", -1),
        ("seats_available", 1.5),
        ("seats_available", True),
        ("seats_available", 2_147_483_648),
    ],
)
def test_create_rejects_invalid_fields(
    event_client, event_auth, event_payload, db_session, field, invalid
):
    response = event_client.post(
        "/api/events",
        json=event_payload | {field: invalid},
        headers=event_auth["admin"],
    )
    assert response.status_code == 422
    assert db_session.scalar(select(Event)) is None


def test_create_requires_all_fields(event_client, event_auth, event_payload):
    del event_payload["venue"]
    response = event_client.post(
        "/api/events", json=event_payload, headers=event_auth["admin"]
    )
    assert response.status_code == 422


@pytest.fixture
def concurrent_events(test_engine, monkeypatch):
    monkeypatch.setenv("JWT_SECRET", "test-only-key-for-isolated-event-tests")
    get_settings.cache_clear()
    prefix = uuid4().hex
    with Session(test_engine) as session:
        admin = User(
            name="Admin",
            email=f"{prefix}@example.com",
            password_hash="unused",
            role="admin",
        )
        session.add(admin)
        session.commit()
        admin_id = admin.id

    def request_session():
        with Session(test_engine) as session:
            yield session

    app.dependency_overrides[get_session] = request_session
    try:
        with TestClient(app) as client:
            yield (
                client,
                {"Authorization": f"Bearer {issue_access_token(admin_id)}"},
                prefix,
            )
    finally:
        app.dependency_overrides.pop(get_session)
        get_settings.cache_clear()
        with test_engine.begin() as connection:
            connection.execute(delete(Event).where(Event.event_code.startswith(prefix)))
            connection.execute(delete(User).where(User.id == admin_id))


def test_concurrent_create_translates_database_unique_violation(
    concurrent_events, event_payload, test_engine
):
    client, headers, code = concurrent_events
    barrier = Barrier(2)

    def after_lookup(connection, cursor, statement, parameters, context, executemany):
        if "SELECT events.id FROM events WHERE events.event_code =" in " ".join(
            statement.split()
        ):
            barrier.wait(timeout=5)

    sqlalchemy_event.listen(test_engine, "after_cursor_execute", after_lookup)
    try:

        def create():
            return client.post(
                "/api/events",
                json=event_payload | {"event_code": code},
                headers=headers,
            )

        with ThreadPoolExecutor(max_workers=2) as executor:
            requests = [executor.submit(create) for _ in range(2)]
            responses = [request.result(timeout=10) for request in requests]
    finally:
        sqlalchemy_event.remove(test_engine, "after_cursor_execute", after_lookup)

    assert sorted(response.status_code for response in responses) == [201, 409]
    assert next(
        response for response in responses if response.status_code == 409
    ).json() == {"detail": "Event code is already in use."}
    with Session(test_engine) as session:
        assert (
            len(session.scalars(select(Event).where(Event.event_code == code)).all())
            == 1
        )
