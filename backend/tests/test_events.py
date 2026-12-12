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
from app.models import Booking, Event, User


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
        ("event_datetime", "0001-01-01T00:00:00+01:00"),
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
    lookups = []

    def after_lookup(connection, cursor, statement, parameters, context, executemany):
        if "SELECT events.id FROM events WHERE events.event_code =" in " ".join(
            statement.split()
        ):
            lookups.append(statement)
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

    assert len(lookups) == 2
    assert sorted(response.status_code for response in responses) == [201, 409]
    assert next(
        response for response in responses if response.status_code == 409
    ).json() == {"detail": "Event code is already in use."}
    with Session(test_engine) as session:
        assert (
            len(session.scalars(select(Event).where(Event.event_code == code)).all())
            == 1
        )


@pytest.fixture
def created_event(event_client, event_auth, event_payload):
    response = event_client.post(
        "/api/events", json=event_payload, headers=event_auth["admin"]
    )
    assert response.status_code == 201
    return response.json()


@pytest.fixture
def event_update(event_payload):
    return {
        key: value for key, value in event_payload.items() if key != "seats_available"
    }


def add_booking_history(db_session, event_id, status="confirmed"):
    user_id = db_session.scalar(select(User.id).where(User.role == "user"))
    booking = Booking(
        user_id=user_id,
        event_id=event_id,
        tickets=2,
        total_price=Decimal("39.90"),
        status=status,
    )
    db_session.add(booking)
    db_session.commit()
    return booking.id


def test_put_keeps_existing_code_inventory_and_booking_history(
    event_client, event_auth, created_event, event_update, db_session
):
    event_id = created_event["id"]
    booking_id = add_booking_history(db_session, event_id)
    db_session.get(Event, event_id).seats_available = 10
    db_session.commit()
    replacement = event_update | {
        "name": "Renamed",
        "venue": "Main Hall",
        "category": "Theatre",
        "event_datetime": (datetime.now(UTC) + timedelta(days=10)).isoformat(),
        "ticket_price": "49.50",
    }

    response = event_client.put(
        f"/api/events/{event_id}", json=replacement, headers=event_auth["admin"]
    )

    assert response.status_code == 200
    body = response.json()
    assert body["id"] == event_id
    assert body["event_code"] == created_event["event_code"]
    for field in ("name", "venue", "category", "ticket_price"):
        assert body[field] == replacement[field]
    assert datetime.fromisoformat(body["event_datetime"]) == datetime.fromisoformat(
        replacement["event_datetime"]
    )
    assert body["seats_available"] == 10
    booking = db_session.get(Booking, booking_id)
    assert (booking.event_id, booking.tickets, booking.total_price, booking.status) == (
        event_id,
        2,
        Decimal("39.90"),
        "confirmed",
    )


def test_put_allows_a_new_code_but_rejects_a_code_owned_by_another_event(
    event_client, event_auth, created_event, event_update, event_payload, db_session
):
    headers = event_auth["admin"]
    assert (
        event_client.post(
            "/api/events", json=event_payload | {"event_code": "TAKEN"}, headers=headers
        ).status_code
        == 201
    )
    url = f"/api/events/{created_event['id']}"

    conflict = event_client.put(
        url,
        json=event_update | {"event_code": "TAKEN", "name": "Lost update"},
        headers=headers,
    )

    assert conflict.status_code == 409
    assert conflict.json() == {"detail": "Event code is already in use."}
    assert db_session.get(Event, created_event["id"]).name == created_event["name"]
    response = event_client.put(
        url, json=event_update | {"event_code": "AVAILABLE"}, headers=headers
    )
    assert response.status_code == 200
    assert response.json()["event_code"] == "AVAILABLE"


@pytest.mark.parametrize(
    "invalid",
    [
        {"seats_available": 50},
        {"seats_available": 0},
        {"category": ""},
        {"ticket_price": "-1"},
        {"event_datetime": "2030-01-01T01:00:00"},
    ],
)
def test_put_rejects_invalid_updates_and_explicit_inventory(
    event_client, event_auth, created_event, event_update, invalid, db_session
):
    event_id = created_event["id"]
    response = event_client.put(
        f"/api/events/{event_id}",
        json=event_update | invalid,
        headers=event_auth["admin"],
    )
    assert response.status_code == 422
    assert (
        db_session.get(Event, event_id).seats_available
        == created_event["seats_available"]
    )


def test_put_requires_all_event_details(
    event_client, event_auth, created_event, event_update
):
    del event_update["venue"]
    response = event_client.put(
        f"/api/events/{created_event['id']}",
        json=event_update,
        headers=event_auth["admin"],
    )
    assert response.status_code == 422


def test_admin_deletes_event_without_booking_history(
    event_client, event_auth, created_event, db_session
):
    event_id = created_event["id"]
    response = event_client.delete(
        f"/api/events/{event_id}", headers=event_auth["admin"]
    )
    assert response.status_code == 204
    assert response.content == b""
    assert db_session.get(Event, event_id) is None


@pytest.mark.parametrize("status", ["confirmed", "cancelled"])
def test_delete_preserves_booking_history(
    event_client, event_auth, created_event, db_session, status
):
    event_id = created_event["id"]
    booking_id = add_booking_history(db_session, event_id, status)
    response = event_client.delete(
        f"/api/events/{event_id}", headers=event_auth["admin"]
    )

    assert response.status_code == 409
    assert response.json() == {
        "detail": "Event has booking history and cannot be deleted."
    }
    assert db_session.get(Event, event_id) is not None
    assert db_session.get(Booking, booking_id).status == status


@pytest.mark.parametrize("method", ["PUT", "DELETE"])
def test_update_and_delete_report_missing_events(
    event_client, event_auth, event_update, method
):
    response = event_client.request(
        method, "/api/events/2147483647", json=event_update, headers=event_auth["admin"]
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "Event not found."}


@pytest.mark.parametrize("method", ["PUT", "DELETE"])
@pytest.mark.parametrize(("role", "expected"), [(None, 401), ("user", 403)])
def test_update_and_delete_require_admin(
    event_client, event_auth, created_event, event_update, method, role, expected
):
    response = event_client.request(
        method,
        f"/api/events/{created_event['id']}",
        json=event_update,
        headers=event_auth.get(role),
    )
    assert response.status_code == expected


def test_admin_adds_seats(event_client, event_auth, created_event, db_session):
    event_id = created_event["id"]
    response = event_client.post(
        f"/api/events/{event_id}/add-seats",
        json={"seats": 50},
        headers=event_auth["admin"],
    )
    assert response.status_code == 200
    assert response.json()["seats_available"] == created_event["seats_available"] + 50
    assert (
        db_session.get(Event, event_id).seats_available
        == response.json()["seats_available"]
    )


@pytest.mark.parametrize(
    "invalid",
    [
        {},
        {"seats": 0},
        {"seats": -1},
        {"seats": 1.5},
        {"seats": "5"},
        {"seats": True},
        {"seats": 2_147_483_648},
    ],
)
def test_add_seats_rejects_invalid_amounts(
    event_client, event_auth, created_event, db_session, invalid
):
    event_id = created_event["id"]
    response = event_client.post(
        f"/api/events/{event_id}/add-seats", json=invalid, headers=event_auth["admin"]
    )
    assert response.status_code == 422
    assert (
        db_session.get(Event, event_id).seats_available
        == created_event["seats_available"]
    )


def test_add_seats_does_not_overflow_inventory(
    event_client, event_auth, created_event, db_session
):
    event_id = created_event["id"]
    response = event_client.post(
        f"/api/events/{event_id}/add-seats",
        json={"seats": 2_147_483_647},
        headers=event_auth["admin"],
    )
    assert response.status_code == 409
    assert response.json() == {
        "detail": "Adding seats would exceed the inventory limit."
    }
    assert (
        db_session.get(Event, event_id).seats_available
        == created_event["seats_available"]
    )


def test_add_seats_reports_missing_event(event_client, event_auth):
    response = event_client.post(
        "/api/events/2147483647/add-seats",
        json={"seats": 5},
        headers=event_auth["admin"],
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "Event not found."}


@pytest.mark.parametrize(("role", "expected"), [(None, 401), ("user", 403)])
def test_add_seats_requires_admin(
    event_client, event_auth, created_event, role, expected
):
    response = event_client.post(
        f"/api/events/{created_event['id']}/add-seats",
        json={"seats": 5},
        headers=event_auth.get(role),
    )
    assert response.status_code == expected


def test_concurrent_seat_additions_lock_the_event_row(
    concurrent_events, event_payload, test_engine
):
    client, headers, code = concurrent_events
    created = client.post(
        "/api/events", json=event_payload | {"event_code": code}, headers=headers
    )
    assert created.status_code == 201
    event_id = created.json()["id"]
    barrier = Barrier(2)
    lock_queries = []

    def before_row_lock(
        connection, cursor, statement, parameters, context, executemany
    ):
        if "FROM events" in statement and "FOR UPDATE" in statement:
            lock_queries.append(statement)
            barrier.wait(timeout=5)

    def add(seats):
        return client.post(
            f"/api/events/{event_id}/add-seats", json={"seats": seats}, headers=headers
        )

    sqlalchemy_event.listen(test_engine, "before_cursor_execute", before_row_lock)
    try:
        with ThreadPoolExecutor(max_workers=2) as executor:
            requests = [executor.submit(add, seats) for seats in (5, 7)]
            responses = [request.result(timeout=10) for request in requests]
    finally:
        sqlalchemy_event.remove(test_engine, "before_cursor_execute", before_row_lock)

    assert [response.status_code for response in responses] == [200, 200]
    assert len(lock_queries) == 2
    totals = sorted(response.json()["seats_available"] for response in responses)
    assert totals in ([17, 24], [19, 24])
    with Session(test_engine) as session:
        assert session.get(Event, event_id).seats_available == 24


def test_list_preserves_details_of_events_created_before_the_api(
    event_client, event_auth, db_session
):
    event = Event(
        event_code="LEGACY-" + "X" * 130,
        name="  Original title  ",
        venue="City Hall",
        category="Music",
        event_datetime=datetime.now(UTC) + timedelta(days=1),
        ticket_price=Decimal("19.95"),
        seats_available=0,
    )
    db_session.add(event)
    db_session.commit()

    response = event_client.get("/api/events", headers=event_auth["user"])

    assert response.status_code == 200
    assert response.json()[0]["event_code"] == event.event_code
    assert response.json()[0]["name"] == event.name
