from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from threading import Barrier

import pytest
from sqlalchemy import DateTime, literal, select, text
from sqlalchemy import event as sqlalchemy_event
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import issue_access_token
from app.models import Booking, Event, User
from tests.conftest import make_event


@pytest.fixture
def confirmed_booking(event_client, event_auth, db_session):
    event = make_event()
    db_session.add(event)
    db_session.commit()
    response = event_client.post(
        f"/api/events/{event.id}/book", json={"tickets": 2}, headers=event_auth["user"]
    )
    assert response.status_code == 201
    return response.json()


def cancel(event_client, booking, headers):
    return event_client.post(f"/api/bookings/{booking['id']}/cancel", headers=headers)


def assert_state(session, booking, status, seats):
    stored = session.execute(
        select(
            Booking.status, Booking.tickets, Booking.total_price, Booking.booked_at
        ).where(Booking.id == booking["id"])
    ).one()
    assert stored == (
        status,
        booking["tickets"],
        Decimal(booking["total_price"]),
        datetime.fromisoformat(booking["booked_at"]),
    )
    assert (
        session.scalar(
            select(Event.seats_available).where(Event.id == booking["event_id"])
        )
        == seats
    )


def test_owner_cancels_and_history_preserves_original_booking(
    event_client, event_auth, db_session, confirmed_booking
):
    headers = event_auth["user"]
    before = event_client.get("/api/bookings/me", headers=headers)
    assert before.status_code == 200
    [original] = before.json()

    response = cancel(event_client, confirmed_booking, headers)

    assert response.status_code == 200
    assert response.json() == original | {"status": "cancelled"}
    assert_state(db_session, confirmed_booking, "cancelled", 5)
    assert event_client.get("/api/bookings/me", headers=headers).json() == [
        response.json()
    ]


@pytest.mark.parametrize("role", ["user", "admin"])
def test_non_owner_cannot_cancel_even_if_admin(
    event_client, event_auth, db_session, confirmed_booking, role
):
    if role == "admin":
        headers = event_auth["admin"]
    else:
        other = User(name="Other", email="other@example.com", password_hash="unused")
        db_session.add(other)
        db_session.commit()
        headers = {"Authorization": f"Bearer {issue_access_token(other.id)}"}

    response = cancel(event_client, confirmed_booking, headers)

    assert response.status_code == 403
    assert response.json() == {
        "detail": "Only the booking owner can cancel this booking."
    }
    assert_state(db_session, confirmed_booking, "confirmed", 3)


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer invalid-token"}])
def test_cancellation_requires_authentication(
    event_client, db_session, confirmed_booking, headers
):
    response = cancel(event_client, confirmed_booking, headers)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    assert_state(db_session, confirmed_booking, "confirmed", 3)


def test_missing_booking_returns_not_found(event_client, event_auth):
    response = event_client.post(
        "/api/bookings/2147483647/cancel", headers=event_auth["user"]
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "Booking not found."}


def test_cannot_cancel_after_event_starts(
    event_client, event_auth, db_session, confirmed_booking
):
    event = db_session.get(Event, confirmed_booking["event_id"])
    event.event_datetime = datetime.now(UTC) - timedelta(seconds=1)
    db_session.commit()

    response = cancel(event_client, confirmed_booking, event_auth["user"])

    assert response.status_code == 409
    assert response.json() == {"detail": "Event has already started."}
    assert_state(db_session, confirmed_booking, "confirmed", 3)


def test_cannot_cancel_at_exact_start_time(
    event_client, event_auth, db_session, confirmed_booking
):
    start = db_session.get(Event, confirmed_booking["event_id"]).event_datetime
    clock_reads = []

    def read_exact_start(state):
        if "clock_timestamp()" in str(state.statement):
            clock_reads.append(start)
            state.statement = select(literal(start, type_=DateTime(timezone=True)))

    sqlalchemy_event.listen(db_session, "do_orm_execute", read_exact_start)
    try:
        response = cancel(event_client, confirmed_booking, event_auth["user"])
    finally:
        sqlalchemy_event.remove(db_session, "do_orm_execute", read_exact_start)

    assert response.status_code == 409
    assert response.json() == {"detail": "Event has already started."}
    assert clock_reads == [start]
    assert_state(db_session, confirmed_booking, "confirmed", 3)


def test_cannot_cancel_twice(event_client, event_auth, db_session, confirmed_booking):
    assert (
        cancel(event_client, confirmed_booking, event_auth["user"]).status_code == 200
    )

    response = cancel(event_client, confirmed_booking, event_auth["user"])

    assert response.status_code == 409
    assert response.json() == {"detail": "Booking is already cancelled."}
    assert_state(db_session, confirmed_booking, "cancelled", 5)


def test_cancellation_failure_rolls_back_status_and_inventory(
    event_client, event_auth, db_session, confirmed_booking
):
    db_session.execute(
        text("""
        CREATE FUNCTION reject_cancellation() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF NEW.status <> 'cancelled'
                OR (SELECT seats_available FROM events WHERE id = NEW.event_id) <> 5 THEN
                RAISE EXCEPTION 'cancellation had not restored inventory and changed status';
            END IF;
            RAISE check_violation USING MESSAGE = 'forced cancellation failure';
        END;
        $$
    """)
    )
    db_session.execute(
        text("""
        CREATE TRIGGER reject_cancellation AFTER UPDATE ON bookings
        FOR EACH ROW EXECUTE FUNCTION reject_cancellation()
    """)
    )
    db_session.commit()

    with pytest.raises(IntegrityError, match="forced cancellation failure"):
        cancel(event_client, confirmed_booking, event_auth["user"])

    assert_state(db_session, confirmed_booking, "confirmed", 3)


@pytest.mark.parametrize("also_book", [False, True])
def test_coordinated_cancellation_uses_event_first_locks_and_preserves_inventory(
    test_engine, concurrent_bookings, also_book
):
    client, headers, user_ids, event_id = concurrent_bookings
    url = f"/api/events/{event_id}/book"
    initial = client.post(url, json={"tickets": 2}, headers=headers[0])
    assert initial.status_code == 201
    booking = initial.json()
    barrier = Barrier(2)
    lock_order = {}

    def before_row_lock(
        connection, cursor, statement, parameters, context, executemany
    ):
        if "FOR UPDATE" not in statement:
            return
        if "FROM events" in statement:
            lock_order.setdefault(connection, []).append("events")
            barrier.wait(timeout=5)
        elif "FROM bookings" in statement:
            lock_order.setdefault(connection, []).append("bookings")

    def second_request():
        if also_book:
            return client.post(url, json={"tickets": 3}, headers=headers[1])
        return cancel(client, booking, headers[0])

    sqlalchemy_event.listen(test_engine, "before_cursor_execute", before_row_lock)
    try:
        with ThreadPoolExecutor(max_workers=2) as executor:
            first = executor.submit(cancel, client, booking, headers[0])
            second = executor.submit(second_request)
            responses = [first.result(timeout=10), second.result(timeout=10)]
    finally:
        sqlalchemy_event.remove(test_engine, "before_cursor_execute", before_row_lock)

    assert len(lock_order) == 2
    if also_book:
        assert [response.status_code for response in responses] == [200, 201]
        assert sorted(lock_order.values()) == [["events"], ["events", "bookings"]]
    else:
        assert sorted(response.status_code for response in responses) == [200, 409]
        assert all(order == ["events", "bookings"] for order in lock_order.values())
        conflict = next(
            response for response in responses if response.status_code == 409
        )
        assert conflict.json() == {"detail": "Booking is already cancelled."}

    with Session(test_engine) as session:
        assert_state(session, booking, "cancelled", 2 if also_book else 5)
        stored = session.scalars(
            select(Booking).where(Booking.event_id == event_id).order_by(Booking.id)
        ).all()
        assert [
            (row.user_id, row.status, row.tickets, row.total_price) for row in stored
        ] == (
            [
                (user_ids[0], "cancelled", 2, Decimal("39.90")),
                (user_ids[1], "confirmed", 3, Decimal("59.85")),
            ]
            if also_book
            else [(user_ids[0], "cancelled", 2, Decimal("39.90"))]
        )


def test_add_seats_keeps_capacity_for_confirmed_bookings(
    event_client, event_auth, db_session, confirmed_booking
):
    response = event_client.post(
        f"/api/events/{confirmed_booking['event_id']}/add-seats",
        json={"seats": 2_147_483_644},
        headers=event_auth["admin"],
    )

    assert response.status_code == 409
    assert_state(db_session, confirmed_booking, "confirmed", 3)
    assert (
        cancel(event_client, confirmed_booking, event_auth["user"]).status_code == 200
    )
    assert_state(db_session, confirmed_booking, "cancelled", 5)


def test_cancellation_reports_legacy_inventory_overflow_without_changes(
    event_client, event_auth, db_session, confirmed_booking
):
    event = db_session.get(Event, confirmed_booking["event_id"])
    event.seats_available = 2_147_483_647
    db_session.commit()

    response = cancel(event_client, confirmed_booking, event_auth["user"])

    assert response.status_code == 409
    assert response.json() == {
        "detail": "Restoring seats would exceed the inventory limit."
    }
    assert_state(db_session, confirmed_booking, "confirmed", 2_147_483_647)
