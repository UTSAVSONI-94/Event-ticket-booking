from fastapi import APIRouter, HTTPException

from app.api.dependencies import CurrentUser, DatabaseSession, ResourceID
from app.api.errors import error_responses
from app.schemas.bookings import BookingHistoryView
from app.services import bookings, events

router = APIRouter(prefix="/api/bookings", tags=["bookings"])


@router.get("/me", responses=error_responses(401))
def my_bookings(
    session: DatabaseSession, user: CurrentUser
) -> list[BookingHistoryView]:
    return bookings.list_user_bookings(session, user.id)


@router.post("/{id}/cancel", responses=error_responses(401, 403, 404, 409, 422))
def cancel_booking(
    booking_id: ResourceID, session: DatabaseSession, user: CurrentUser
) -> BookingHistoryView:
    try:
        return bookings.cancel_booking(session, booking_id, user.id)
    except (bookings.BookingNotFoundError, events.EventNotFoundError) as error:
        raise HTTPException(status_code=404, detail="Booking not found.") from error
    except bookings.BookingOwnershipError as error:
        raise HTTPException(
            status_code=403, detail="Only the booking owner can cancel this booking."
        ) from error
    except bookings.BookingAlreadyCancelledError as error:
        raise HTTPException(
            status_code=409, detail="Booking is already cancelled."
        ) from error
    except bookings.EventStartedError as error:
        raise HTTPException(
            status_code=409, detail="Event has already started."
        ) from error
    except events.EventInventoryLimitError as error:
        raise HTTPException(
            status_code=409, detail="Restoring seats would exceed the inventory limit."
        ) from error
