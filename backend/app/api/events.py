from fastapi import APIRouter, HTTPException, status

from app.api.dependencies import AdminUser, CurrentUser, DatabaseSession
from app.schemas.events import EventCreate, EventView
from app.services import events

router = APIRouter(prefix="/api/events", tags=["events"])


@router.post("", status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate, session: DatabaseSession, admin: AdminUser
) -> EventView:
    try:
        return events.create_event(session, payload)
    except events.DuplicateEventCodeError as error:
        raise HTTPException(
            status_code=409, detail="Event code is already in use."
        ) from error


@router.get("")
def list_events(session: DatabaseSession, user: CurrentUser) -> list[EventView]:
    return events.list_upcoming_events(session)
