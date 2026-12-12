from fastapi import APIRouter

from app.api.dependencies import CurrentUser, DatabaseSession
from app.schemas.bookings import BookingHistoryView
from app.services import bookings

router = APIRouter(prefix="/api/bookings", tags=["bookings"])


@router.get("/me")
def my_bookings(
    session: DatabaseSession, user: CurrentUser
) -> list[BookingHistoryView]:
    return bookings.list_user_bookings(session, user.id)
