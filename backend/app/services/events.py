from psycopg.errors import UniqueViolation
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Event
from app.schemas.events import EventCreate, EventView


class DuplicateEventCodeError(Exception):
    pass


def ensure_event_code_available(session: Session, code: str) -> None:
    existing_id = session.scalar(select(Event.id).where(Event.event_code == code))
    if existing_id is not None:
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


def list_upcoming_events(session: Session) -> list[EventView]:
    events = session.scalars(
        select(Event)
        .where(Event.event_datetime > func.statement_timestamp())
        .order_by(Event.event_datetime, Event.id)
    )
    return [EventView.model_validate(event) for event in events]
