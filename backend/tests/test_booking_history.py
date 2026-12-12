from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import event as sqlalchemy_event
from sqlalchemy import select

from app.models import Booking, Event, User


def test_empty_booking_history(event_client, event_auth):
    response = event_client.get("/api/bookings/me", headers=event_auth["user"])
    assert response.status_code == 200
    assert response.json() == []


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer invalid-token"}])
def test_booking_history_requires_authentication(event_client, headers):
    response = event_client.get("/api/bookings/me", headers=headers)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_history_shows_only_own_bookings_with_event_details_and_stable_order(
    event_client, event_auth, db_session
):
    user_id = db_session.scalar(select(User.id).where(User.role == "user"))
    admin_id = db_session.scalar(select(User.id).where(User.role == "admin"))
    now = datetime.now(UTC)
    events = [
        Event(
            event_code=f"HISTORY-{i}",
            name=f"Show {i}",
            venue="Town Hall",
            category="Concert",
            event_datetime=now + timedelta(days=i - 1),
            ticket_price=Decimal("50.00"),
            seats_available=15,
        )
        for i in range(3)
    ]
    db_session.add_all(events)
    db_session.flush()

    def make_booking(event, owner, status, booked_at):
        return Booking(
            user_id=owner,
            event_id=event.id,
            tickets=2,
            total_price=Decimal("39.90"),
            status=status,
            booked_at=booked_at,
        )

    older = make_booking(events[0], user_id, "confirmed", now - timedelta(days=1))
    confirmed = make_booking(events[1], user_id, "confirmed", now)
    cancelled = make_booking(events[2], user_id, "cancelled", now)
    other = make_booking(events[1], admin_id, "confirmed", now)
    db_session.add_all([older, confirmed, cancelled, other])
    db_session.commit()
    expected = [
        {
            "id": booking.id,
            "user_id": user_id,
            "event_id": event.id,
            "tickets": 2,
            "total_price": "39.90",
            "booked_at": booking.booked_at.isoformat().replace("+00:00", "Z"),
            "status": booking.status,
            "event": {
                "id": event.id,
                "event_code": event.event_code,
                "name": event.name,
                "venue": event.venue,
                "category": event.category,
                "event_datetime": event.event_datetime.isoformat().replace(
                    "+00:00", "Z"
                ),
            },
        }
        for booking, event in [
            (cancelled, events[2]),
            (confirmed, events[1]),
            (older, events[0]),
        ]
    ]
    db_session.expunge_all()
    connection = db_session.connection()
    reads = []

    def count_booking_and_event_reads(
        connection, cursor, statement, parameters, context, executemany
    ):
        if statement.lstrip().upper().startswith("SELECT") and any(
            f"FROM {table}" in statement for table in ("bookings", "events")
        ):
            reads.append(statement)

    sqlalchemy_event.listen(
        connection, "before_cursor_execute", count_booking_and_event_reads
    )
    try:
        response = event_client.get("/api/bookings/me", headers=event_auth["user"])
    finally:
        sqlalchemy_event.remove(
            connection, "before_cursor_execute", count_booking_and_event_reads
        )

    assert response.status_code == 200
    assert response.json() == expected
    assert len(reads) == 1
