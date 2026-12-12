from sqlalchemy import DateTime, func, select
from sqlalchemy.orm import Session, joinedload

from app.models import Booking
from app.schemas.bookings import BookingHistoryView, BookingView
from app.services.events import get_event_for_update


class EventStartedError(Exception):
    pass


class InsufficientSeatsError(Exception):
    pass


def book_tickets(
    session: Session, event_id: int, user_id: int, tickets: int
) -> BookingView:
    try:
        event = get_event_for_update(session, event_id)

        # Read the wall clock after any lock wait. The transaction may have started
        # earlier when the authentication dependency loaded the user.
        booked_at = session.execute(
            select(func.clock_timestamp(type_=DateTime(timezone=True)))
        ).scalar_one()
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
