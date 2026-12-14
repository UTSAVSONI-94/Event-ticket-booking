from datetime import datetime

from sqlalchemy import DateTime, func, select
from sqlalchemy.orm import Session, joinedload

from app.models import Booking
from app.schemas.bookings import BookingHistoryView, BookingView
from app.schemas.events import MAX_SEATS
from app.services.events import EventInventoryLimitError, get_event_for_update


class EventStartedError(Exception):
    pass


class InsufficientSeatsError(Exception):
    pass


class BookingNotFoundError(Exception):
    pass


class BookingOwnershipError(Exception):
    pass


class BookingAlreadyCancelledError(Exception):
    pass


def _database_now(session: Session) -> datetime:
    # Read the wall clock after all locks. The auth query may have started
    # the transaction earlier, before a wait on the event or booking row.
    return session.execute(
        select(func.clock_timestamp(type_=DateTime(timezone=True)))
    ).scalar_one()


def book_tickets(
    session: Session, event_id: int, user_id: int, tickets: int
) -> BookingView:
    try:
        event = get_event_for_update(session, event_id)

        booked_at = _database_now(session)
        if event.event_datetime <= booked_at:
            raise EventStartedError
        if tickets > event.seats_available:
            raise InsufficientSeatsError

        event.seats_available -= tickets
        booking = Booking(
            user_id=user_id,
            event_id=event.id,
            tickets=tickets,
            total_price=event.ticket_price * tickets,
            booked_at=booked_at,
            status="confirmed",
        )
        session.add(booking)
        session.flush()
        result = BookingView.model_validate(booking)
        session.commit()
    except Exception:
        session.rollback()
        raise
    return result


def list_user_bookings(session: Session, user_id: int) -> list[BookingHistoryView]:
    bookings = session.scalars(
        select(Booking)
        .options(joinedload(Booking.event, innerjoin=True))
        .where(Booking.user_id == user_id)
        .order_by(Booking.booked_at.desc(), Booking.id.desc())
    )
    return [BookingHistoryView.model_validate(booking) for booking in bookings]


def cancel_booking(
    session: Session, booking_id: int, user_id: int
) -> BookingHistoryView:
    try:
        # The first lookup locates the event without locking the booking.
        event_id = session.scalar(
            select(Booking.event_id).where(Booking.id == booking_id)
        )
        if event_id is None:
            raise BookingNotFoundError

        event = get_event_for_update(session, event_id)
        booking = session.scalar(
            select(Booking)
            .where(Booking.id == booking_id, Booking.event_id == event.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if booking is None:
            raise BookingNotFoundError
        if booking.user_id != user_id:
            raise BookingOwnershipError
        if booking.status == "cancelled":
            raise BookingAlreadyCancelledError
        if event.event_datetime <= _database_now(session):
            raise EventStartedError

        restored_seats = event.seats_available + booking.tickets
        if restored_seats > MAX_SEATS:
            raise EventInventoryLimitError

        event.seats_available = restored_seats
        booking.status = "cancelled"
        session.flush()
        result = BookingHistoryView.model_validate(booking)
        session.commit()
    except Exception:
        session.rollback()
        raise
    return result
