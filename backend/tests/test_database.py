from datetime import UTC, datetime, timedelta, timezone
from decimal import Decimal

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session


def records():
    from app.models import Booking, Event, User

    user = User(name="Ada", email="  ADA@Example.com ", password_hash="test-hash")
    event = Event(
        event_code="EV-1",
        name="Concert",
        venue="Hall",
        category="Music",
        event_datetime=datetime(2030, 1, 1, 13, tzinfo=timezone(timedelta(hours=1))),
        ticket_price=Decimal("19.95"),
        seats_available=20,
    )
    return Booking(
        user=user, event=event, tickets=3, total_price=event.ticket_price * 3
    )


def test_models_persist_relationships_and_exact_values(db_session):
    from app.models import Booking

    booking = records()
    db_session.add(booking)
    db_session.commit()
    booking_id = booking.id
    db_session.expunge_all()

    saved = db_session.get(Booking, booking_id)
    assert saved.user.email == "ada@example.com"
    assert saved.user.role == "user"
    assert saved.user.password_hash == "test-hash"
    assert saved.user.bookings == [saved]
    assert saved.event.bookings == [saved]
    assert saved.status == "confirmed"
    assert saved.tickets == 3
    assert saved.total_price == Decimal("59.85")
    assert isinstance(saved.total_price, Decimal)
    assert saved.event.ticket_price == Decimal("19.95")
    assert saved.event.event_datetime == datetime(2030, 1, 1, 12, tzinfo=UTC)
    for timestamp in (
        saved.event.event_datetime,
        saved.event.created_at,
        saved.event.updated_at,
        saved.user.created_at,
        saved.booked_at,
    ):
        assert timestamp.utcoffset() == timedelta(0)


@pytest.mark.parametrize(
    ("statement", "sqlstate", "constraint"),
    [
        ("UPDATE users SET name = ' '", "23514", "ck_users_name_nonempty"),
        (
            "UPDATE users SET email = 'ADA@example.com'",
            "23514",
            "ck_users_email_normalized",
        ),
        ("UPDATE users SET role = 'owner'", "23514", "ck_users_role"),
        ("UPDATE events SET event_code = ' '", "23514", "ck_events_code_nonempty"),
        ("UPDATE events SET name = ' '", "23514", "ck_events_name_nonempty"),
        ("UPDATE events SET venue = ' '", "23514", "ck_events_venue_nonempty"),
        ("UPDATE events SET category = ' '", "23514", "ck_events_category_nonempty"),
        ("UPDATE events SET ticket_price = -1", "23514", "ck_events_ticket_price"),
        (
            "UPDATE events SET seats_available = -1",
            "23514",
            "ck_events_seats_available",
        ),
        ("UPDATE bookings SET tickets = 0", "23514", "ck_bookings_tickets"),
        ("UPDATE bookings SET total_price = -1", "23514", "ck_bookings_total_price"),
        ("UPDATE bookings SET status = 'pending'", "23514", "ck_bookings_status"),
        ("UPDATE bookings SET user_id = -1", "23503", "fk_bookings_user_id"),
        ("UPDATE bookings SET event_id = -1", "23503", "fk_bookings_event_id"),
        ("DELETE FROM users", "23503", "fk_bookings_user_id"),
        ("DELETE FROM events", "23503", "fk_bookings_event_id"),
        (
            "INSERT INTO users (name, email, password_hash) SELECT name, email, password_hash FROM users",
            "23505",
            "uq_users_email",
        ),
        (
            "INSERT INTO events (event_code, name, venue, category, event_datetime, "
            "ticket_price, seats_available) SELECT event_code, name, venue, category, "
            "event_datetime, ticket_price, seats_available FROM events",
            "23505",
            "uq_events_event_code",
        ),
    ],
)
def test_postgresql_rejects_invalid_changes(
    db_session, statement, sqlstate, constraint
):
    booking = records()
    db_session.add(booking)
    db_session.commit()

    with pytest.raises(IntegrityError) as error:
        db_session.execute(text(statement))

    assert error.value.orig.sqlstate == sqlstate
    assert error.value.orig.diag.constraint_name == constraint
    db_session.rollback()
    assert db_session.scalar(select(func.count()).select_from(type(booking))) == 1


def test_committed_rows_are_rolled_back_when_test_session_closes(test_engine):
    from app.models import Booking
    from tests.conftest import isolated_session

    with isolated_session(test_engine) as session:
        session.add(records())
        session.commit()
        assert session.scalar(select(func.count()).select_from(Booking)) == 1

    with Session(test_engine) as session:
        assert session.scalar(select(func.count()).select_from(Booking)) == 0
        assert session.scalar(text("SELECT current_database()")) == "tickets_test"
        assert session.scalar(text("SELECT current_schema()")).startswith("pytest_")


@pytest.mark.parametrize(
    "unsafe_url",
    [
        None,
        "sqlite:///:memory:",
        "postgresql+psycopg://tickets:placeholder@localhost:55432/tickets",
        "postgresql+psycopg://tickets:placeholder@example.com:55433/tickets_test",
        "postgresql+psycopg://tickets:placeholder@/tickets_test",
        "postgresql+psycopg://tickets:placeholder@localhost:55433/tickets_test?host=example.com",
    ],
)
def test_database_guard_rejects_unsafe_targets(unsafe_url):
    from tests.conftest import validate_test_url

    with pytest.raises(ValueError):
        validate_test_url(
            "postgresql+psycopg://tickets:placeholder@127.0.0.1:55432/tickets",
            unsafe_url,
        )


def test_database_guard_rejects_same_database_through_host_alias():
    from tests.conftest import validate_test_url

    with pytest.raises(ValueError):
        validate_test_url(
            "postgresql+psycopg://tickets_test:placeholder@127.0.0.1:55433/tickets_test",
            "postgresql+psycopg://tickets_test:placeholder@localhost:55433/tickets_test",
        )


def test_api_datetime_requires_an_offset_and_normalizes_to_utc():
    from pydantic import TypeAdapter, ValidationError

    from app.schemas.types import UTCDateTime

    adapter = TypeAdapter(UTCDateTime)
    with pytest.raises(ValidationError):
        adapter.validate_python("2030-01-01T12:00:00")
    assert adapter.validate_python("2030-01-01T13:00:00+01:00") == datetime(
        2030, 1, 1, 12, tzinfo=UTC
    )
