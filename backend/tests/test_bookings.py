from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from threading import Barrier

import pytest
from sqlalchemy import DateTime, func, literal, select, text
from sqlalchemy import event as sqlalchemy_event
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Booking, Event, User
from tests.conftest import make_event


@pytest.fixture
def bookable_event(db_session):
    event = make_event()
    db_session.add(event)
    db_session.commit()
    return event


def assert_no_booking(db_session, event_id, expected_seats):
    assert (
        db_session.scalar(select(Event.seats_available).where(Event.id == event_id))
        == expected_seats
    )
    assert db_session.scalar(select(func.count()).select_from(Booking)) == 0


@pytest.mark.parametrize("tickets", [1, 2, 5])
def test_creates_confirmed_booking_and_reduces_inventory(
    event_client, event_auth, db_session, bookable_event, tickets
):
    event_id = bookable_event.id
    user_id = db_session.scalar(select(User.id).where(User.role == "user"))
    before = db_session.scalar(select(func.clock_timestamp()))
    response = event_client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": tickets},
        headers=event_auth["user"],
    )
    after = db_session.scalar(select(func.clock_timestamp()))

    assert response.status_code == 201
    body = response.json()
    assert body["user_id"] == user_id
    assert body["event_id"] == event_id
    assert body["tickets"] == tickets
    assert body["total_price"] == str(Decimal("19.95") * tickets)
    assert body["status"] == "confirmed"
    booked_at = datetime.fromisoformat(body["booked_at"])
    assert booked_at.utcoffset() == timedelta(0)
    assert before <= booked_at <= after

    db_session.expire_all()
    stored = db_session.get(Booking, body["id"])
    assert (stored.user_id, stored.event_id, stored.tickets) == (
        user_id,
        event_id,
        tickets,
    )
    assert stored.total_price == Decimal("19.95") * tickets
    assert stored.booked_at == booked_at
    assert stored.status == "confirmed"
    assert db_session.get(Event, event_id).seats_available == 5 - tickets


@pytest.mark.parametrize(("seats", "tickets"), [(4, 5), (0, 1)])
def test_rejects_insufficient_inventory(
    event_client, event_auth, db_session, bookable_event, seats, tickets
):
    event_id = bookable_event.id
    bookable_event.seats_available = seats
    db_session.commit()

    response = event_client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": tickets},
        headers=event_auth["user"],
    )

    assert response.status_code == 409
    assert response.json() == {"detail": "Not enough seats available."}
    assert_no_booking(db_session, event_id, seats)


def test_rejects_more_than_five_tickets_even_when_inventory_is_available(
    event_client, event_auth, db_session, bookable_event
):
    event_id = bookable_event.id
    bookable_event.seats_available = 12
    db_session.commit()

    response = event_client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": 6},
        headers=event_auth["user"],
    )

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "tickets"]
    assert_no_booking(db_session, event_id, 12)


def test_rejects_past_event(event_client, event_auth, db_session, bookable_event):
    event_id = bookable_event.id
    bookable_event.event_datetime = datetime.now(UTC) - timedelta(days=1)
    db_session.commit()

    response = event_client.post(
        f"/api/events/{event_id}/book", json={"tickets": 1}, headers=event_auth["user"]
    )

    assert response.status_code == 409
    assert response.json() == {"detail": "Event has already started."}
    assert_no_booking(db_session, event_id, 5)


def test_rejects_booking_at_exact_start_time(
    event_client, event_auth, db_session, bookable_event
):
    event_id = bookable_event.id
    start = bookable_event.event_datetime
    clock_reads = []

    def read_exact_start(state):
        if "clock_timestamp()" in str(state.statement):
            clock_reads.append(start)
            state.statement = select(literal(start, type_=DateTime(timezone=True)))

    sqlalchemy_event.listen(db_session, "do_orm_execute", read_exact_start)
    try:
        response = event_client.post(
            f"/api/events/{event_id}/book",
            json={"tickets": 1},
            headers=event_auth["user"],
        )
    finally:
        sqlalchemy_event.remove(db_session, "do_orm_execute", read_exact_start)

    assert response.status_code == 409
    assert response.json() == {"detail": "Event has already started."}
    assert clock_reads == [start]
    assert_no_booking(db_session, event_id, 5)


def test_rejects_missing_event(event_client, event_auth, db_session):
    response = event_client.post(
        "/api/events/2147483647/book", json={"tickets": 1}, headers=event_auth["user"]
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "Event not found."}
    assert db_session.scalar(select(func.count()).select_from(Booking)) == 0


@pytest.mark.parametrize(
    "payload",
    [
        {"tickets": 0},
        {"tickets": -1},
        {"tickets": 1.5},
        {"tickets": 1.0},
        {"tickets": True},
        {"tickets": False},
        {"tickets": "2"},
        {"tickets": None},
        {},
        [],
        {"tickets": 1, "user_id": 99},
    ],
)
def test_rejects_invalid_ticket_payload_without_changes(
    event_client, event_auth, db_session, bookable_event, payload
):
    response = event_client.post(
        f"/api/events/{bookable_event.id}/book",
        json=payload,
        headers=event_auth["user"],
    )
    assert response.status_code == 422
    assert_no_booking(db_session, bookable_event.id, 5)


def test_rejects_malformed_json_without_changes(
    event_client, event_auth, db_session, bookable_event
):
    response = event_client.post(
        f"/api/events/{bookable_event.id}/book",
        content='{"tickets":',
        headers=event_auth["user"] | {"Content-Type": "application/json"},
    )
    assert response.status_code == 422
    assert_no_booking(db_session, bookable_event.id, 5)


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer invalid-token"}])
def test_booking_requires_authentication(
    event_client, db_session, bookable_event, headers
):
    response = event_client.post(
        f"/api/events/{bookable_event.id}/book", json={"tickets": 1}, headers=headers
    )
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    assert_no_booking(db_session, bookable_event.id, 5)


def test_booking_retains_price_after_event_update(
    event_client, event_auth, db_session, bookable_event
):
    event_id = bookable_event.id
    response = event_client.post(
        f"/api/events/{event_id}/book", json={"tickets": 2}, headers=event_auth["user"]
    )
    assert response.status_code == 201
    booking_id = response.json()["id"]
    updated = event_client.put(
        f"/api/events/{event_id}",
        json={
            "event_code": bookable_event.event_code,
            "name": bookable_event.name,
            "venue": bookable_event.venue,
            "category": bookable_event.category,
            "event_datetime": bookable_event.event_datetime.isoformat(),
            "ticket_price": "50.00",
        },
        headers=event_auth["admin"],
    )

    assert updated.status_code == 200
    assert db_session.get(Booking, booking_id).total_price == Decimal("39.90")
    assert db_session.get(Event, event_id).ticket_price == Decimal("50.00")
    assert db_session.get(Event, event_id).seats_available == 3


def test_booking_insert_failure_rolls_back_inventory(
    event_client, event_auth, db_session, bookable_event
):
    event_id = bookable_event.id
    db_session.execute(
        text("""
        CREATE FUNCTION reject_booking() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF (SELECT seats_available FROM events WHERE id = NEW.event_id) <> 3 THEN
                RAISE EXCEPTION 'inventory was not decremented before insert';
            END IF;
            RAISE check_violation USING MESSAGE = 'forced booking insert failure';
        END;
        $$
    """)
    )
    db_session.execute(
        text("""
        CREATE TRIGGER reject_booking BEFORE INSERT ON bookings
        FOR EACH ROW EXECUTE FUNCTION reject_booking()
    """)
    )
    db_session.commit()

    with pytest.raises(IntegrityError, match="forced booking insert failure"):
        event_client.post(
            f"/api/events/{event_id}/book",
            json={"tickets": 2},
            headers=event_auth["user"],
        )

    assert_no_booking(db_session, event_id, 5)


@pytest.mark.parametrize("tickets", [2, 3])
def test_independent_concurrent_bookings_do_not_oversell(
    test_engine, concurrent_bookings, tickets
):
    client, headers, user_ids, event_id = concurrent_bookings
    barrier = Barrier(2)
    lock_connections = []

    def before_row_lock(
        connection, cursor, statement, parameters, context, executemany
    ):
        if "FROM events" in statement and "FOR UPDATE" in statement:
            lock_connections.append(connection)
            barrier.wait(timeout=5)

    def book(headers):
        return client.post(
            f"/api/events/{event_id}/book", json={"tickets": tickets}, headers=headers
        )

    sqlalchemy_event.listen(test_engine, "before_cursor_execute", before_row_lock)
    try:
        with ThreadPoolExecutor(max_workers=2) as executor:
            requests = [executor.submit(book, header) for header in headers]
            responses = [request.result(timeout=10) for request in requests]
    finally:
        sqlalchemy_event.remove(test_engine, "before_cursor_execute", before_row_lock)

    expected_statuses = [201, 201] if tickets == 2 else [201, 409]
    assert sorted(response.status_code for response in responses) == expected_statuses
    assert len(set(lock_connections)) == 2
    successful_users = {
        user_id
        for user_id, response in zip(user_ids, responses, strict=True)
        if response.status_code == 201
    }
    with Session(test_engine) as session:
        bookings = session.scalars(
            select(Booking).where(Booking.event_id == event_id)
        ).all()
        assert {booking.user_id for booking in bookings} == successful_users
        assert len(bookings) == len(successful_users)
        assert all(
            booking.tickets == tickets
            and booking.total_price == Decimal("19.95") * tickets
            and booking.status == "confirmed"
            for booking in bookings
        )
        assert session.get(Event, event_id).seats_available == 5 - tickets * len(
            bookings
        )
