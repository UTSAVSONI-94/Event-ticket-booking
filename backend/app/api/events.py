from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status

from app.api.dependencies import AdminUser, CurrentUser, DatabaseSession, ResourceID
from app.api.errors import error_responses
from app.schemas.bookings import BookingCreate, BookingView
from app.schemas.events import (
    AddSeats,
    EventCreate,
    EventDetails,
    EventSearch,
    EventView,
)
from app.services import bookings, events

router = APIRouter(prefix="/api/events", tags=["events"])


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    responses=error_responses(401, 403, 409, 422),
)
def create_event(
    payload: EventCreate, session: DatabaseSession, admin: AdminUser
) -> EventView:
    try:
        return events.create_event(session, payload)
    except events.DuplicateEventCodeError as error:
        raise HTTPException(
            status_code=409, detail="Event code is already in use."
        ) from error


@router.get("", responses=error_responses(401))
def list_events(session: DatabaseSession, user: CurrentUser) -> list[EventView]:
    return events.list_upcoming_events(session)


@router.get("/search", responses=error_responses(401, 422))
def search_events(
    filters: Annotated[EventSearch, Query()],
    session: DatabaseSession,
    user: CurrentUser,
) -> list[EventView]:
    return events.list_upcoming_events(session, filters)


@router.put("/{id}", responses=error_responses(401, 403, 404, 409, 422))
def update_event(
    event_id: ResourceID,
    payload: EventDetails,
    session: DatabaseSession,
    admin: AdminUser,
) -> EventView:
    try:
        return events.update_event(session, event_id, payload)
    except events.EventNotFoundError as error:
        raise HTTPException(status_code=404, detail="Event not found.") from error
    except events.DuplicateEventCodeError as error:
        raise HTTPException(
            status_code=409, detail="Event code is already in use."
        ) from error


@router.delete(
    "/{id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=error_responses(401, 403, 404, 409, 422),
)
def delete_event(
    event_id: ResourceID, session: DatabaseSession, admin: AdminUser
) -> Response:
    try:
        events.delete_event(session, event_id)
    except events.EventNotFoundError as error:
        raise HTTPException(status_code=404, detail="Event not found.") from error
    except events.EventHasBookingsError as error:
        raise HTTPException(
            status_code=409, detail="Event has booking history and cannot be deleted."
        ) from error
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{id}/add-seats", responses=error_responses(401, 403, 404, 409, 422))
def add_seats(
    event_id: ResourceID, payload: AddSeats, session: DatabaseSession, admin: AdminUser
) -> EventView:
    try:
        return events.add_seats(session, event_id, payload.seats)
    except events.EventNotFoundError as error:
        raise HTTPException(status_code=404, detail="Event not found.") from error
    except events.EventInventoryLimitError as error:
        raise HTTPException(
            status_code=409, detail="Adding seats would exceed the inventory limit."
        ) from error


@router.post(
    "/{id}/book",
    status_code=status.HTTP_201_CREATED,
    responses=error_responses(401, 404, 409, 422),
)
def book_event(
    event_id: ResourceID,
    payload: BookingCreate,
    session: DatabaseSession,
    user: CurrentUser,
) -> BookingView:
    try:
        return bookings.book_tickets(session, event_id, user.id, payload.tickets)
    except events.EventNotFoundError as error:
        raise HTTPException(status_code=404, detail="Event not found.") from error
    except bookings.EventStartedError as error:
        raise HTTPException(
            status_code=409, detail="Event has already started."
        ) from error
    except bookings.InsufficientSeatsError as error:
        raise HTTPException(
            status_code=409, detail="Not enough seats available."
        ) from error
