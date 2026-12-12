from psycopg.errors import ForeignKeyViolation, UniqueViolation
from sqlalchemy import exists, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Booking, Event
from app.schemas.events import (
    MAX_SEATS,
    EventCreate,
    EventDetails,
    EventSearch,
    EventView,
)


class DuplicateEventCodeError(Exception):
    pass


class EventNotFoundError(Exception):
    pass


class EventHasBookingsError(Exception):
    pass


class EventInventoryLimitError(Exception):
    pass


def ensure_event_code_available(
    session: Session, code: str, *, current_event_id: int | None = None
) -> None:
    existing_id = session.scalar(select(Event.id).where(Event.event_code == code))
    if existing_id is not None and existing_id != current_event_id:
        raise DuplicateEventCodeError


def save_event(session: Session, event: Event) -> EventView:
    try:
        session.flush()
        session.refresh(event)
        # Snapshot values before releasing the lock or committing the insert.
        result = EventView.model_validate(event)
        session.commit()
    except IntegrityError as error:
        session.rollback()
        if (
            isinstance(error.orig, UniqueViolation)
            and error.orig.diag.constraint_name == "uq_events_event_code"
        ):
            raise DuplicateEventCodeError from error
        raise
    return result


def create_event(session: Session, payload: EventCreate) -> EventView:
    ensure_event_code_available(session, payload.event_code)
    event = Event(**payload.model_dump())
    session.add(event)
    return save_event(session, event)


def list_upcoming_events(
    session: Session, filters: EventSearch | None = None
) -> list[EventView]:
    query = (
        select(Event)
        .where(Event.event_datetime > func.statement_timestamp())
        .order_by(Event.event_datetime, Event.id)
    )
    if filters is not None:
        if filters.name:
            query = query.where(Event.name.icontains(filters.name, autoescape=True))
        if filters.venue:
            query = query.where(Event.venue.icontains(filters.venue, autoescape=True))
        if filters.category:
            query = query.where(
                func.lower(Event.category) == func.lower(filters.category)
            )
        if filters.start_date is not None:
            query = query.where(Event.event_datetime >= filters.start_date)
        if filters.end_date is not None:
            query = query.where(Event.event_datetime <= filters.end_date)
        if filters.min_price is not None:
            query = query.where(Event.ticket_price >= filters.min_price)
        if filters.max_price is not None:
            query = query.where(Event.ticket_price <= filters.max_price)
    return [EventView.model_validate(event) for event in session.scalars(query)]


def get_event_for_update(session: Session, event_id: int) -> Event:
    event = session.scalar(
        select(Event)
        .where(Event.id == event_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if event is None:
        raise EventNotFoundError
    return event


def update_event(session: Session, event_id: int, payload: EventDetails) -> EventView:
    event = get_event_for_update(session, event_id)
    ensure_event_code_available(session, payload.event_code, current_event_id=event.id)
    for field, value in payload.model_dump().items():
        setattr(event, field, value)
    return save_event(session, event)


def delete_event(session: Session, event_id: int) -> None:
    event = get_event_for_update(session, event_id)
    if session.scalar(select(exists().where(Booking.event_id == event.id))):
        raise EventHasBookingsError
    session.delete(event)
    try:
        session.commit()
    except IntegrityError as error:
        session.rollback()
        if (
            isinstance(error.orig, ForeignKeyViolation)
            and error.orig.diag.constraint_name == "fk_bookings_event_id"
        ):
            raise EventHasBookingsError from error
        raise


def add_seats(session: Session, event_id: int, seats: int) -> EventView:
    event = get_event_for_update(session, event_id)
    updated_seats = event.seats_available + seats
    if updated_seats > MAX_SEATS:
        raise EventInventoryLimitError
    event.seats_available = updated_seats
    return save_event(session, event)
