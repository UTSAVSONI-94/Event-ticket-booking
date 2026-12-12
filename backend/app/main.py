from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.api.auth import router as auth_router
from app.api.bookings import router as bookings_router
from app.api.events import router as events_router

app = FastAPI(title="Event Ticket Booking")
app.include_router(auth_router)
app.include_router(events_router)
app.include_router(bookings_router)


@app.exception_handler(RequestValidationError)
async def validation_error(
    request: Request, error: RequestValidationError
) -> JSONResponse:
    # Pydantic's input and context fields may contain credentials or the raw request body.
    details = [
        {"loc": issue["loc"], "msg": issue["msg"], "type": issue["type"]}
        for issue in error.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": details})


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
